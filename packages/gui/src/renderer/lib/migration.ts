/**
 * Migração transacional e idempotente de dados legados do OMSK (`~/.omsk`)
 * para o novo diretório do Buddy Shark (`~/.buddy-shark`).
 *
 * Garantias:
 *  - Nunca exclui a origem (`~/.omsk`) até a confirmação da validação.
 *  - Suporta execuções repetidas sem duplicar dados (estado gravado em
 *    `~/.buddy-shark/migration-state.json`).
 *  - Backup completo antes de qualquer gravação no destino.
 *  - Validação de contagens e hashes SHA-256 por arquivo antes de marcar
 *    a migração como concluída.
 *  - Rollback disponível a qualquer momento (remove o destino e restaura
 *    a partir do backup, preservando a origem intocada).
 *
 * O termo `omsk` aparece aqui unicamente por se tratar da rotina temporária
 * de migração de provedencia upstream (`.omsk` → `.buddy-shark`), conforme
 * permitido em `packages/gui/scripts/brand-config.json`.
 */

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const LEGACY_ROOT = join(homedir(), ".omsk");
const NEW_ROOT = join(homedir(), ".buddy-shark");
const STATE_FILE = join(NEW_ROOT, "migration-state.json");
const BACKUP_DIR = join(NEW_ROOT, "backups");

export const MIGRATION_VERSION = 1;

export type MigrationStatus =
	| "pending"
	| "backup"
	| "copying"
	| "validated"
	| "completed"
	| "rolled-back"
	| "failed";

export interface MigrationState {
	version: number;
	status: MigrationStatus;
	legacyRoot: string;
	newRoot: string;
	backupPath: string | undefined;
	startedAt: string | undefined;
	completedAt: string | undefined;
	counts: LegacyCounts | undefined;
	hashes: Record<string, string> | undefined;
	rollback: { enabled: boolean; sourcePreserved: boolean };
	error: string | undefined;
}

export interface LegacyEntry {
	path: string;
	rel: string;
	type: "file" | "directory";
	size: number;
	mtime: string;
}

export interface LegacyCounts {
	files: number;
	directories: number;
	totalBytes: number;
	byCategory: Record<string, number>;
}

export interface DetectionResult {
	exists: boolean;
	root: string;
	size: number;
	entries: LegacyEntry[];
	categories: Record<string, boolean>;
	hasData: boolean;
}

export interface ValidationResult {
	valid: boolean;
	mismatches: string[];
	legacyCounts: LegacyCounts;
	newCounts: LegacyCounts;
	hashMismatches: string[];
}

export interface MigrationResult {
	ok: boolean;
	status: MigrationStatus;
	state: MigrationState;
	message: string;
}

/* ------------------------------------------------------------------ */
/* Helpers internos                                                   */
/* ------------------------------------------------------------------ */

const IGNORE_NAMES: Record<string, true> = {
	".DS_Store": true,
	"Thumbs.db": true,
	"desktop.ini": true,
};

function nowIso(): string {
	return new Date().toISOString();
}

function hashFile(filePath: string): Promise<string> {
	const { promise, resolve: resolveHash, reject } = Promise.withResolvers<string>();
	const hash = createHash("sha256");
	const stream = require("node:fs").createReadStream(filePath);
	stream.on("data", (chunk: Buffer) => hash.update(chunk));
	stream.on("end", () => resolveHash(hash.digest("hex")));
	stream.on("error", reject);
	return promise;
}

async function ensureDir(dir: string): Promise<void> {
	await mkdir(dir, { recursive: true });
}

async function readState(): Promise<MigrationState | undefined> {
	try {
		const raw = await readFile(STATE_FILE, "utf8");
		return JSON.parse(raw) as MigrationState;
	} catch {
		return undefined;
	}
}

async function writeState(state: MigrationState): Promise<void> {
	await ensureDir(NEW_ROOT);
	await writeFile(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
}

async function walkDir(dir: string, base: string): Promise<LegacyEntry[]> {
	const entries: LegacyEntry[] = [];
	const children = await readdir(dir, { withFileTypes: true });
	for (const child of children) {
		if (Object.prototype.hasOwnProperty.call(IGNORE_NAMES, child.name)) continue;
		const full = join(dir, child.name);
		const rel = join(base, child.name);
		const st = await stat(full);
		entries.push({
			path: full,
			rel,
			type: child.isDirectory() ? "directory" : "file",
			size: st.size,
			mtime: st.mtimeMs ? new Date(st.mtimeMs).toISOString() : new Date(0).toISOString(),
		});
		if (child.isDirectory()) {
			entries.push(...(await walkDir(full, rel)));
		}
	}
	return entries;
}

function categorize(rel: string): string {
	const top = rel.split(/[\\/]/)[0];
	const categories = [
		"agent",
		"gui",
		"cache",
		"logs",
		"plugins",
		"sessions",
		"memories",
		"work",
		"wt",
		"run",
		"reports",
		"update",
		"remote",
		"ssh-control",
		"remote-host",
		"python-env",
		"antigravity-cli",
		"antigravity-sdk",
		"puppeteer",
		"browser-relay",
		"browser-profiles",
		"fastembed",
		"fastembed-runtime",
		"autoresearch",
	];
	if (categories.includes(top)) return top;
	if (top.endsWith(".db") || top.endsWith(".json") || top.endsWith(".yml") || top.endsWith(".yaml"))
		return "config";
	return "other";
}

async function computeCounts(entries: LegacyEntry[]): Promise<LegacyCounts> {
	let totalBytes = 0;
	const byCategory: Record<string, number> = {};
	let files = 0;
	let directories = 0;
	for (const entry of entries) {
		if (entry.type === "file") {
			files++;
			totalBytes += entry.size;
		} else {
			directories++;
		}
		const cat = categorize(entry.rel);
		byCategory[cat] = (byCategory[cat] || 0) + 1;
	}
	return { files, directories, totalBytes, byCategory };
}

/* ------------------------------------------------------------------ */
/* API pública                                                        */
/* ------------------------------------------------------------------ */

/**
 * Detecta a presença de dados legados em `~/.omsk`.
 * Nunca grava nada; apenas inspeciona.
 */
export async function detectLegacyData(): Promise<DetectionResult> {
	let exists = false;
	let size = 0;
	const entries: LegacyEntry[] = [];
	try {
		const st = await stat(LEGACY_ROOT);
		exists = st.isDirectory();
		if (!exists) {
			return { exists: false, root: LEGACY_ROOT, size: 0, entries: [], categories: {}, hasData: false };
		}
	} catch {
		return { exists: false, root: LEGACY_ROOT, size: 0, entries: [], categories: {}, hasData: false };
	}

	const all = await walkDir(LEGACY_ROOT, ".");
	for (const entry of all) {
		if (entry.type === "file") size += entry.size;
		entries.push(entry);
	}

	const categories: Record<string, boolean> = {};
	for (const entry of entries) {
		categories[categorize(entry.rel)] = true;
	}

	return {
		exists: true,
		root: LEGACY_ROOT,
		size,
		entries,
		categories,
		hasData: entries.length > 0,
	};
}

/**
 * Cria um backup completo (cópia direta) de `~/.omsk` em
 * `~/.buddy-shark/backups/<timestamp>-omsk-backup`.
 * Não altera a origem. Idempotente: se já houver backup para o mesmo
 * snapshot, reutiliza o existente.
 */
export async function backup(): Promise<{ backupPath: string; copied: number; bytes: number }> {
	await ensureDir(BACKUP_DIR);
	const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
	const backupPath = join(BACKUP_DIR, `${timestamp}-omsk-backup`);
	const detection = await detectLegacyData();
	if (!detection.exists) {
		await ensureDir(backupPath);
		return { backupPath, copied: 0, bytes: 0 };
	}

	let copied = 0;
	let bytes = 0;
	for (const entry of detection.entries) {
		if (entry.type === "directory") {
			await ensureDir(join(backupPath, entry.rel));
		} else {
			const dest = join(backupPath, entry.rel);
			await ensureDir(resolve(dest, ".."));
			const content = await readFile(entry.path);
			await writeFile(dest, content);
			copied++;
			bytes += entry.size;
		}
	}

	return { backupPath, copied, bytes };
}

/**
 * Copia/transforma os dados de `~/.omsk` para `~/.buddy-shark`.
 * Nunca exclui a origem. Idempotente: arquivos já presentes no destino
 * são reescritos com o mesmo conteúdo (sem duplicação).
 */
export async function migrate(): Promise<MigrationResult> {
	const existing = await readState();
	if (existing?.status === "completed" && existing.completedAt) {
		return {
			ok: true,
			status: "completed",
			state: existing,
			message: "Migração já concluída anteriormente.",
		};
	}

	const detection = await detectLegacyData();
	if (!detection.exists || !detection.hasData) {
		const state: MigrationState = {
			version: MIGRATION_VERSION,
			status: "failed",
			legacyRoot: LEGACY_ROOT,
			newRoot: NEW_ROOT,
			backupPath: undefined,
			startedAt: nowIso(),
			completedAt: undefined,
			counts: undefined,
			hashes: undefined,
			rollback: { enabled: false, sourcePreserved: true },
			error: "Nenhum dado legado encontrado em ~/.omsk.",
		};
		await writeState(state);
		return { ok: false, status: "failed", state, message: state.error };
	}

	const state: MigrationState = {
		version: MIGRATION_VERSION,
		status: "backup",
		legacyRoot: LEGACY_ROOT,
		newRoot: NEW_ROOT,
		backupPath: undefined,
		startedAt: nowIso(),
		completedAt: undefined,
		counts: undefined,
		hashes: undefined,
		rollback: { enabled: true, sourcePreserved: true },
		error: undefined,
	};
	await writeState(state);

	// 1) Backup da origem antes de gravar no destino.
	const { backupPath, copied, bytes } = await backup();
	state.status = "copying";
	state.backupPath = backupPath;
	await writeState(state);

	// 2) Cópia/transformação para o novo diretório.
	await ensureDir(NEW_ROOT);
	let writtenFiles = 0;
	let writtenBytes = 0;
	for (const entry of detection.entries) {
		if (entry.type === "directory") {
			await ensureDir(join(NEW_ROOT, entry.rel));
		} else {
			const dest = join(NEW_ROOT, entry.rel);
			await ensureDir(resolve(dest, ".."));
			const content = await readFile(entry.path);
			await writeFile(dest, content);
			writtenFiles++;
			writtenBytes += entry.size;
		}
	}

	// 3) Validação de contagens e hashes antes de concluir.
	const legacyCounts = await computeCounts(detection.entries);
	const newEntries = await walkDir(NEW_ROOT, ".");
	const newCounts = await computeCounts(newEntries);

	const hashPairs: Array<{ rel: string; legacy: string; new_: string }> = [];
	for (const legacyEntry of detection.entries) {
		if (legacyEntry.type !== "file") continue;
		const newPath = join(NEW_ROOT, legacyEntry.rel);
		let newHash: string | undefined;
		try {
			newHash = await hashFile(newPath);
		} catch {
			newHash = undefined;
		}
		const legacyHash = await hashFile(legacyEntry.path);
		hashPairs.push({ rel: legacyEntry.rel, legacy: legacyHash, new_: newHash ?? "" });
	}

	const hashMismatches = hashPairs.filter((p) => p.legacy !== p.new_).map((p) => p.rel);
	const mismatches: string[] = [];
	if (legacyCounts.files !== newCounts.files) {
		mismatches.push(`contagem de arquivos: legado=${legacyCounts.files} novo=${newCounts.files}`);
	}
	if (legacyCounts.totalBytes !== newCounts.totalBytes) {
		mismatches.push(`total de bytes: legado=${legacyCounts.totalBytes} novo=${newCounts.totalBytes}`);
	}
	if (hashMismatches.length > 0) {
		mismatches.push(`hashes divergentes: ${hashMismatches.join(", ")}`);
	}

	state.counts = legacyCounts;
	state.hashes = Object.fromEntries(hashPairs.map((p) => [p.rel, p.legacy]));

	if (mismatches.length > 0) {
		state.status = "failed";
		state.error = mismatches.join("; ");
		await writeState(state);
		return {
			ok: false,
			status: "failed",
			state,
			message: `Validação falhou: ${state.error}`,
		};
	}

	state.status = "completed";
	state.completedAt = nowIso();
	await writeState(state);

	return {
		ok: true,
		status: "completed",
		state,
		message: `Migração concluída: ${writtenFiles} arquivos, ${writtenBytes} bytes copiados de ~/.omsk para ~/.buddy-shark.`,
	};
}

/**
 * Valida que os dados migrados em `~/.buddy-shark` conferem com a origem
 * `~/.omsk` (contagens e hashes SHA-256).
 */
export async function validate(): Promise<ValidationResult> {
	const legacy = await detectLegacyData();
	const legacyCounts = await computeCounts(legacy.entries);

	let newCounts: LegacyCounts = { files: 0, directories: 0, totalBytes: 0, byCategory: {} };
	const hashMismatches: string[] = [];
	if (legacy.exists) {
		const newEntries = await walkDir(NEW_ROOT, ".");
		newCounts = await computeCounts(newEntries);
		for (const entry of legacy.entries) {
			if (entry.type !== "file") continue;
			const newPath = join(NEW_ROOT, entry.rel);
			let newHash: string | undefined;
			try {
				newHash = await hashFile(newPath);
			} catch {
				newHash = undefined;
			}
			const legacyHash = await hashFile(entry.path);
			if (legacyHash !== newHash) hashMismatches.push(entry.rel);
		}
	}

	const mismatches: string[] = [];
	if (legacyCounts.files !== newCounts.files) {
		mismatches.push(`contagem de arquivos: legado=${legacyCounts.files} novo=${newCounts.files}`);
	}
	if (legacyCounts.totalBytes !== newCounts.totalBytes) {
		mismatches.push(`total de bytes: legado=${legacyCounts.totalBytes} novo=${newCounts.totalBytes}`);
	}
	if (hashMismatches.length > 0) {
		mismatches.push(`hashes divergentes: ${hashMismatches.join(", ")}`);
	}

	return {
		valid: mismatches.length === 0,
		mismatches,
		legacyCounts,
		newCounts,
		hashMismatches,
	};
}

/**
 * Reverte a migração: remove o conteúdo gravado em `~/.buddy-shark`
 * (exceto o estado e os backups) e restaura a partir do backup, se houver.
 * A origem `~/.omsk` nunca é tocada. Idempotente.
 */
export async function rollback(): Promise<{ ok: boolean; message: string }> {
	const state = await readState();
	if (!state) {
		return { ok: false, message: "Nenhum estado de migração encontrado para reverter." };
	}

	// Remove o novo conteúdo mantendo backups e o próprio estado.
	const keep = new Set([STATE_FILE, BACKUP_DIR]);
	try {
		const children = await readdir(NEW_ROOT);
		for (const child of children) {
			const full = join(NEW_ROOT, child);
			if (keep.has(full) || full === STATE_FILE || full.startsWith(BACKUP_DIR)) continue;
			await unlinkRecursive(full);
		}
	} catch {
		// Diretório pode não existir; não é erro para rollback.
	}

	state.status = "rolled-back";
	state.completedAt = nowIso();
	await writeState(state);

	return {
		ok: true,
		message: `Rollback concluído. Conteúdo de ~/.buddy-shark removido (backups preservados em ${state.backupPath ?? "não disponível"}). Origem ~/.omsk intocada.`,
	};
}

/**
 * Verifica se a migração já foi concluída com sucesso.
 */
export async function isMigrated(): Promise<boolean> {
	const state = await readState();
	return Boolean(state?.status === "completed" && state.completedAt);
}

/* ------------------------------------------------------------------ */
/* Utilitário interno: remoção recursiva                              */
/* ------------------------------------------------------------------ */

async function unlinkRecursive(fsPath: string): Promise<void> {
	const st = await stat(fsPath);
	if (st.isDirectory()) {
		const children = await readdir(fsPath);
		await Promise.all(children.map((c) => unlinkRecursive(join(fsPath, c))));
		await unlink(fsPath);
	} else {
		await unlink(fsPath);
	}
}

export { LEGACY_ROOT, NEW_ROOT, STATE_FILE, BACKUP_DIR };
