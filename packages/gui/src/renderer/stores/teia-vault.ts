/**
 * Buddy Shark — Teia Vault Store (Mente em Teia).
 *
 * Persistência real em SQLite para notas e arestas do vault.
 * Segue o mesmo padrão de SchedulerStore (node:sqlite, WAL, schema versionado).
 * Não mantém dados apenas em memória: o renderer nunca é fonte de verdade exclusiva.
 */

import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { homedir } from "node:os";
import { existsSync, mkdirSync } from "node:fs";
import type { KnowledgeNode, KnowledgeEdge } from "../../shared/buddy-contracts";
import { validateKnowledgeNode, validateKnowledgeEdge } from "../../shared/buddy-contracts";

const SCHEMA_VERSION = "1";

const VAULT_DIR_NAME = ".buddy-shark";
const VAULT_DB_NAME = "teia-vault.sqlite";

export function resolveVaultDbPath(): string {
	const base = homedir();
	const dir = join(base, VAULT_DIR_NAME, "agent");
	if (!existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
	}
	return join(dir, VAULT_DB_NAME);
}

export class TeiaVaultStore {
	readonly #db: DatabaseSync;

	constructor(dbPath?: string) {
		this.#db = new DatabaseSync(dbPath ?? resolveVaultDbPath());
		this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
		this.#initSchema();
	}

	#initSchema(): void {
		// Criar a tabela meta primeiro para poder ler a versão do schema.
		this.#db.exec(`
CREATE TABLE IF NOT EXISTS meta (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);`);

		const version = this.#getMeta("schema");
		if (version !== null && version !== SCHEMA_VERSION) {
			throw new Error(
				`teia-vault.db schema ${version} is newer than this build understands (${SCHEMA_VERSION})`,
			);
		}

		this.#db.exec(`
CREATE TABLE IF NOT EXISTS vault_nodes (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	type TEXT NOT NULL,
	body TEXT NOT NULL,
	path TEXT,
	tags TEXT NOT NULL DEFAULT '[]',
	confidence REAL,
	trust TEXT NOT NULL DEFAULT 'UNVERIFIED',
	provenance TEXT NOT NULL DEFAULT 'USER_CREATED',
	source_file TEXT,
	source_line INTEGER,
	source_session TEXT,
	extracted_at TEXT,
	parser_version TEXT,
	confidence_level TEXT,
	approved_by TEXT,
	approved_at TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vault_edges (
	id TEXT PRIMARY KEY,
	source_id TEXT NOT NULL,
	target_id TEXT NOT NULL,
	relation TEXT NOT NULL,
	confidence_level TEXT NOT NULL DEFAULT 'EXTRACTED',
	weight REAL NOT NULL DEFAULT 1,
	provenance TEXT NOT NULL DEFAULT 'EXTRACTED',
		confidence REAL,
		created_at TEXT NOT NULL
	);

CREATE INDEX IF NOT EXISTS idx_vault_edges_source ON vault_edges(source_id);
CREATE INDEX IF NOT EXISTS idx_vault_edges_target ON vault_edges(target_id);
CREATE INDEX IF NOT EXISTS idx_vault_nodes_type ON vault_nodes(type);
CREATE INDEX IF NOT EXISTS idx_vault_nodes_provenance ON vault_nodes(provenance);
CREATE INDEX IF NOT EXISTS idx_vault_nodes_updated_at ON vault_nodes(updated_at DESC);
`);
		this.#setMeta("schema", SCHEMA_VERSION);
	}

	#getMeta(key: string): string | null {
		const row = this.#db
			.prepare("SELECT value FROM meta WHERE key = ?")
			.get(key) as { value: string } | undefined;
		return row?.value ?? null;
	}

	#setMeta(key: string, value: string): void {
		this.#db
			.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)")
			.run(key, value);
	}

	close(): void {
		try {
			this.#db.close();
		} catch {
			// já fechado — idempotente
		}
	}

	// ---------------------------------------------------------------- nodes

	listNodes(): KnowledgeNode[] {
		const rows = this.#db
			.prepare("SELECT * FROM vault_nodes ORDER BY updated_at DESC")
			.all() as Record<string, unknown>[];
		return rows.map((row) => this.#rowToNode(row));
	}

	getNode(id: string): KnowledgeNode | null {
		const row = this.#db
			.prepare("SELECT * FROM vault_nodes WHERE id = ?")
			.get(id) as Record<string, unknown> | undefined;
		return row ? this.#rowToNode(row) : null;
	}

	/**
	 * Cria ou substitui uma nota. Retorna a nota validada.
	 * Idempotente: salvar duas vezes com o mesmo id não duplica.
	 */
	saveNode(node: KnowledgeNode): KnowledgeNode {
		const validated = validateKnowledgeNode(node);
		const now = new Date().toISOString();
		const record = {
			...validated,
			updatedAt: now,
			createdAt: validated.createdAt || now,
		};

		this.#db
			.prepare(
				`INSERT OR REPLACE INTO vault_nodes (
					id, title, type, body, path, tags, confidence, trust, provenance,
					source_file, source_line, source_session, extracted_at, parser_version,
					confidence_level, approved_by, approved_at, created_at, updated_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			)
			.run(
				record.id,
				record.title,
				record.type,
				record.body,
				record.path ?? null,
				JSON.stringify(record.tags ?? []),
				record.confidence ?? null,
				record.trust,
				record.provenance,
				record.sourceFile ?? null,
				record.sourceLine ?? null,
				record.sourceSession ?? null,
				record.extractedAt ?? null,
				record.parserVersion ?? null,
				record.confidenceLevel ?? null,
				record.approvedBy ?? null,
				record.approvedAt ?? null,
				record.createdAt,
				record.updatedAt,
			);

		return record;
	}

	/**
	 * Atualiza parcialmente uma nota. Campos ausentes são preservados.
	 * Retorna null se a nota não existir.
	 */
	updateNode(id: string, patch: Partial<KnowledgeNode>): KnowledgeNode | null {
		const existing = this.getNode(id);
		if (!existing) return null;

		const merged: KnowledgeNode = {
			...existing,
			...patch,
			id,
			updatedAt: new Date().toISOString(),
		};
		return this.saveNode(merged);
	}

	/**
	 * Exclui uma nota e todas as arestas incidentes (entrada e saída).
	 * Retorna true se algo foi excluído.
	 */
	deleteNode(id: string): boolean {
		const exists = this.#db
			.prepare("SELECT 1 AS present FROM vault_nodes WHERE id = ?")
			.get(id) as { present: number } | undefined;
		if (!exists) return false;

		this.#db.prepare("DELETE FROM vault_edges WHERE source_id = ? OR target_id = ?").run(id, id);
		this.#db.prepare("DELETE FROM vault_nodes WHERE id = ?").run(id);
		return true;
	}

	// ---------------------------------------------------------------- edges

	listEdges(): KnowledgeEdge[] {
		const rows = this.#db
			.prepare("SELECT * FROM vault_edges ORDER BY created_at DESC")
			.all() as Record<string, unknown>[];
		return rows.map((row) => this.#rowToEdge(row));
	}

	getEdge(id: string): KnowledgeEdge | null {
		const row = this.#db
			.prepare("SELECT * FROM vault_edges WHERE id = ?")
			.get(id) as Record<string, unknown> | undefined;
		return row ? this.#rowToEdge(row) : null;
	}

	saveEdge(edge: KnowledgeEdge): KnowledgeEdge {
		const validated = validateKnowledgeEdge(edge);
		const now = new Date().toISOString();
		const record = {
			...validated,
			createdAt: validated.createdAt || now,
		};

		this.#db
			.prepare(
				`INSERT OR REPLACE INTO vault_edges (
					id, source_id, target_id, relation, confidence_level,
					weight, provenance, confidence, created_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			)
			.run(
				record.id,
				record.sourceId,
				record.targetId,
				record.relation,
				record.confidenceLevel,
				record.weight,
				record.provenance,
				record.confidence ?? null,
				record.createdAt,
			);

		return record;
	}

	deleteEdge(id: string): boolean {
		const exists = this.#db
			.prepare("SELECT 1 AS present FROM vault_edges WHERE id = ?")
			.get(id) as { present: number } | undefined;
		if (!exists) return false;

		this.#db.prepare("DELETE FROM vault_edges WHERE id = ?").run(id);
		return true;
	}

	// ---------------------------------------------------------------- backlinks

	/** Arestas de saída de um nó (nós para os quais ele aponta). */
	outgoingEdges(nodeId: string): KnowledgeEdge[] {
		return this.listEdges().filter((e) => e.sourceId === nodeId);
	}

	/** Arestas de entrada de um nó (nós que apontam para ele) — backlinks. */
	incomingEdges(nodeId: string): KnowledgeEdge[] {
		return this.listEdges().filter((e) => e.targetId === nodeId);
	}

	/** Nós vizinhos (entrada + saída) com a aresta que os conecta. */
	neighbors(nodeId: string): { node: KnowledgeNode; edge: KnowledgeEdge; direction: "in" | "out" }[] {
		const result: { node: KnowledgeNode; edge: KnowledgeEdge; direction: "in" | "out" }[] = [];

		for (const e of this.outgoingEdges(nodeId)) {
			const target = this.getNode(e.targetId);
			if (target) result.push({ node: target, edge: e, direction: "out" });
		}
		for (const e of this.incomingEdges(nodeId)) {
			const source = this.getNode(e.sourceId);
			if (source) result.push({ node: source, edge: e, direction: "in" });
		}

		return result;
	}

	// ---------------------------------------------------------------- busca

	/**
	 * Busca full-text simples por título ou corpo (case-insensitive).
	 * Retorna nós que correspondem, ordenados por updated_at desc.
	 */
	searchNodes(query: string): KnowledgeNode[] {
		const q = `%${query.toLowerCase()}%`;
		const rows = this.#db
			.prepare(
				`SELECT * FROM vault_nodes
			 WHERE lower(title) LIKE lower(?) OR lower(body) LIKE lower(?)
			 ORDER BY updated_at DESC`,
			)
			.all(q, q) as Record<string, unknown>[];
		return rows.map((row) => this.#rowToNode(row));
	}

	listNodesByTag(tag: string): KnowledgeNode[] {
		const rows = this.#db
			.prepare("SELECT * FROM vault_nodes WHERE tags LIKE ? ORDER BY updated_at DESC")
			.all(`%"${tag}"%`) as Record<string, unknown>[];
		return rows.map((row) => this.#rowToNode(row));
	}

	// ---------------------------------------------------------------- helpers

	#rowToNode(row: Record<string, unknown>): KnowledgeNode {
		const node: KnowledgeNode = {
			id: String(row.id),
			title: String(row.title),
			type: (row.type as KnowledgeNode["type"]) ?? "note",
			body: String(row.body ?? ""),
			tags: (() => {
				try {
					return JSON.parse(String(row.tags ?? "[]"));
				} catch {
					return [];
				}
			})(),
			confidence: row.confidence == null ? null : Number(row.confidence),
			trust: (row.trust as KnowledgeNode["trust"]) ?? "UNVERIFIED",
			provenance: (row.provenance as KnowledgeNode["provenance"]) ?? "USER_CREATED",
			sourceFile: row.source_file == null ? undefined : String(row.source_file),
			sourceLine: row.source_line == null ? null : Number(row.source_line),
			sourceSession: row.source_session == null ? undefined : String(row.source_session),
			extractedAt: row.extracted_at == null ? undefined : String(row.extracted_at),
			parserVersion: row.parser_version == null ? undefined : String(row.parser_version),
			confidenceLevel: row.confidence_level == null ? undefined : String(row.confidence_level),
			approvedBy: row.approved_by == null ? undefined : String(row.approved_by),
			approvedAt: row.approved_at == null ? undefined : String(row.approved_at),
			createdAt: String(row.created_at),
			updatedAt: String(row.updated_at),
			path: row.path == null ? undefined : String(row.path),
		};
		return validateKnowledgeNode(node);
	}

	#rowToEdge(row: Record<string, unknown>): KnowledgeEdge {
		const r = row as Record<string, unknown>;
		const edge: KnowledgeEdge = {
			id: String(r.id),
			sourceId: String(r.source_id),
			targetId: String(r.target_id),
			relation: (r.relation as KnowledgeEdge["relation"]) ?? "links_to",
			confidenceLevel: ((r.confidence_level as KnowledgeEdge["confidenceLevel"] | undefined) ?? "EXTRACTED"),
			weight: r.weight == null ? 1 : Number(r.weight),
			provenance: (r.provenance as KnowledgeEdge["provenance"]) ?? "EXTRACTED",
			confidence: r.confidence == null ? null : Number(r.confidence),
			createdAt: String(r.created_at),
		};
		return validateKnowledgeEdge(edge);
	}
}
