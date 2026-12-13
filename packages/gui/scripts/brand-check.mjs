#!/usr/bin/env node
/**
 * Buddy Shark — Brand gate (P0).
 *
 * Verifica que nenhum termo de marca antiga vaza na superfície própria do
 * Buddy Shark. Única fonte de verdade: brand-config.json.
 *
 * Modos:
 *  - --strict (CI): sai com código diferente de zero se houver vazamento
 *    proibido, exceção expirada ou exceção fora do caminho permitido.
 *  - --report (auditoria local): gera relatório JSON e Markdown e sai 0
 *    mesmo com achados (apenas para diagnóstico).
 *
 * Config (brand-config.json):
 *  - canonicalTerms: termos da nova marca Buddy Shark (NUNCA proibidos)
 *  - forbiddenLegacyTerms: termos antigos que não podem aparecer na superfície própria
 *  - externalProductTerms: nomes de produtos externos (OpenCode, Claude Code,
 *    Antigravity, etc.) — permitidos, não são vazamento de marca Buddy Shark
 *  - legalProvenancePaths: caminhos onde marca antiga é preservação legal
 *    (NOTICE, LICENSE, SBOM, histórico de migração)
 *  - compatibilityPaths: caminhos onde identificadores técnicos antigos são
 *    mantidos por compatibilidade (sidecar omsk, protocolo omsk://, ~/.omsk)
 *  - temporaryMigrations: caminhos com rotinas temporárias de migração de dados
 *  - exceptions: lista de exceções com { path, term, category, justification,
 *    owner, expiresAt } — expirações são rejeitadas
 *
 * Não aceita exceção genérica em comentário (brand-ok: texto livre).
 */

import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = fileURLToPath(new URL(".", import.meta.url));
const CONFIG_PATH = join(SCRIPT_DIR, "brand-config.json");
const SCRIPT_SELF = join(SCRIPT_DIR, "brand-check.mjs");

const MODE_STRICT = process.argv.includes("--strict");
const MODE_REPORT = process.argv.includes("--report");

const rootArg = process.argv.indexOf("--root");
const REPO_ROOT = rootArg !== -1 && process.argv[rootArg + 1]
	? resolve(process.argv[rootArg + 1])
	: resolve(SCRIPT_DIR, "../../..");

// ---------------------------------------------------------------
// Carregar configuração única de verdade
// ---------------------------------------------------------------
let config;
try {
	config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
} catch (err) {
	console.error(`[brand-check] ERRO: não foi possível ler ${CONFIG_PATH}: ${err.message}`);
	process.exit(2);
}

const {
	canonicalTerms = [],
	forbiddenLegacyTerms = [],
	externalProductTerms = [],
	legalProvenancePaths = [],
	compatibilityPaths = [],
	temporaryMigrations = [],
	exceptions = [],
} = config;

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------
function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termRegex(term, wholeWord = true) {
	const esc = escapeRegExp(term);
	const flag = "gi";
	return new RegExp(wholeWord ? `\\b${esc}\\b` : esc, flag);
}

const FORBIDDEN_RES = forbiddenLegacyTerms.map((t) => ({ term: t, re: termRegex(t) }));
const CANONICAL_RES = canonicalTerms.map((t) => ({ term: t, re: termRegex(t) }));

function matchPath(path, patterns) {
	const rel = relative(REPO_ROOT, path).split(join.sep).join("/");
	return patterns.some((p) => {
		// suporte a glob simples: "packages/gui/src/main/sidecar.ts" ou "*.md"
		const regex = new RegExp("^" + p.replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
		return regex.test(rel);
	});
}

function isExceptionCovered(filePath, term, category) {
	const rel = relative(REPO_ROOT, filePath).split(join.sep).join("/");
	const now = new Date();
	return exceptions.some((ex) => {
		if (ex.term !== term) return false;
		if (!matchPath(filePath, [ex.path])) return false;
		if (ex.category && ex.category !== category) return false;
		if (ex.expiresAt && new Date(ex.expiresAt) < now) return false; // expirada
		return true;
	});
}

// ---------------------------------------------------------------
// Coleta de arquivos (toda a árvore, incluindo ocultos)
// ---------------------------------------------------------------
const SKIP_DIRS = new Set([
	".git",
	"node_modules",
	"dist",
	"out",
	"resources",
	".vite",
	"target",
	".turbo",
	".next",
	"coverage",
]);

const SCAN_EXTS = new Set([
	".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".html", ".css", ".md",
	".mdx", ".txt", ".yml", ".yaml", ".toml", ".tsx", ".jsx", ".vue", ".svelte",
	".gitignore", ".dockerignore", "", // arquivos sem extensão (Dockerfile, Makefile, etc.)
]);

function collect(dir, out = []) {
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return out;
	}
	for (const e of entries) {
		if (SKIP_DIRS.has(e.name)) continue;
		const full = join(dir, e.name);
		if (e.isDirectory()) collect(full, out);
		else if (e.isFile()) {
			const ext = full.slice(full.lastIndexOf("."));
			const baseName = e.name;
			// Arquivos ocultos (ex: .ohmsrc, .config) são escaneados mesmo sem extensão conhecida
			if (SCAN_EXTS.has(ext) || ext === "" || baseName.startsWith(".")) out.push(full);
		}
	}
	return out;
}

const files = collect(REPO_ROOT).filter((f) => f !== SCRIPT_SELF && f !== CONFIG_PATH).sort();

// ---------------------------------------------------------------
// Varredura
// ---------------------------------------------------------------
const violations = []; // { file, line, term, category, matched }
const exceptionsFound = []; // { file, line, term, ex }
const canonicalSeen = []; // { file, line, term }

for (const file of files) {
	let text;
	try {
		text = readFileSync(file, "utf8");
	} catch {
		continue;
	}

	const lines = text.split("\n");

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const lineNo = i + 1;

		// Termos canônicos (apenas registro, nunca violação)
		for (const { term, re } of CANONICAL_RES) {
			if (re.test(line)) canonicalSeen.push({ file, line: lineNo, term });
		}

		// Termos proibidos
		for (const { term, re } of FORBIDDEN_RES) {
			let m;
			re.lastIndex = 0;
			while ((m = re.exec(line)) !== null) {
				// Para termos curtos (<=3 letras), rejeitar nomes compostos com hífen/underscore
				// (ex: omp-kata, omp_rpc) que não são a marca OMP.
				const before = line[m.index - 1] || "";
				const after = line[m.index + m[0].length] || "";
				if (term.length <= 3 && /[-_]/.test(before + after)) continue;

				const category = categorizeViolation(file, term, line);

				// exceção por correspondência exata
				const covered = isExceptionCovered(file, term, category);
				if (covered) {
					exceptionsFound.push({ file, line: lineNo, term, ex: covered });
					continue;
				}

				violations.push({
					file,
					line: lineNo,
					term,
					category,
					matched: m[0],
					context: line.trim(),
				});
			}
		}
	}
}

function categorizeViolation(filePath, term, line) {
	const rel = relative(REPO_ROOT, filePath).split(join.sep).join("/").toLowerCase();

	// caminho de proveniência legal → não é vazamento de marca própria
	if (matchPath(filePath, legalProvenancePaths)) return "legal-provenance";

	// caminho de compatibilidade → identificador técnico mantido
	if (matchPath(filePath, compatibilityPaths)) return "compatibility";

	// caminho de migração temporária → rotina de migração
	if (matchPath(filePath, temporaryMigrations)) return "temporary-migration";

	// nomes de arquivos/diretórios ocultos de config do usuário → compatibilidade
	if (rel.includes(".omsk") || rel.includes(".ohms") || rel.includes(".omp")) return "compatibility";

	// workflows/release/scripts → infraestrutura própria
	if (rel.includes(".github/workflows") || rel.includes("/scripts/")) return "own-surface";

	// docs/ e site/ → superfície própria visível ao usuário
	if (rel.startsWith("docs/") || rel.startsWith("site/")) return "own-surface";

	// README/CHANGELOG na raiz → superfície própria
	if (rel === "readme.md" || rel === "changelog.md" || rel === "release_notes.md")
		return "own-surface";

	// package.json / lockfiles → metadados próprios
	if (rel === "package.json" || rel.endsWith("-lock.json") || rel.endsWith(".lock")) return "own-surface";

	// default: superfície própria
	return "own-surface";
}

// ---------------------------------------------------------------
// Relatório
// ---------------------------------------------------------------
const reportLines = [];
reportLines.push("=== Buddy Shark Brand Gate ===");
reportLines.push(`Modo: ${MODE_STRICT ? "strict (CI)" : MODE_REPORT ? "report (auditoria)" : "padrão"}`);
reportLines.push(`Arquivos escaneados: ${files.length}`);
reportLines.push(`Termos canônicos Buddy Shark encontrados: ${canonicalSeen.length}`);
reportLines.push(`Exceções válidas aplicadas: ${exceptionsFound.length}`);
reportLines.push(`Vazamentos proibidos (injustificados): ${violations.length}`);
reportLines.push("");

if (canonicalSeen.length > 0) {
	reportLines.push("-- Termos canônicos Buddy Shark (registrados, não são violação) --");
	for (const { file, line, term } of canonicalSeen.slice(0, 50)) {
		reportLines.push(`  ${relative(REPO_ROOT, file)}:${line} — ${term}`);
	}
	if (canonicalSeen.length > 50) reportLines.push(`  ... e mais ${canonicalSeen.length - 50}`);
	reportLines.push("");
}

if (exceptionsFound.length > 0) {
	reportLines.push("-- Exceções válidas aplicadas --");
	for (const { file, line, term, ex } of exceptionsFound) {
		reportLines.push(`  ${relative(REPO_ROOT, file)}:${line} — ${term} (categoria: ${ex.category || "—"})`);
	}
	reportLines.push("");
}

if (violations.length > 0) {
	reportLines.push("-- VIOLAÇÕES (vazamentos de marca antiga injustificados) --");
	for (const v of violations) {
		reportLines.push(
			`  [${v.category}] ${relative(REPO_ROOT, v.file)}:${v.line} — termo "${v.term}" (${v.matched}) :: ${v.context.slice(0, 120)}`
		);
	}
	reportLines.push("");
	reportLines.push("RESULT: FAIL — vazamentos de marca antiga encontrados.");
} else {
	reportLines.push("RESULT: PASS — superfície própria livre de vazamentos de marca antiga.");
}

console.log(reportLines.join("\n"));

// ---------------------------------------------------------------
// Relatório JSON e Markdown (modo report)
// ---------------------------------------------------------------
if (MODE_REPORT || violations.length > 0) {
	const reportDir = join(REPO_ROOT, "docs", "audit");
		try {
			mkdirSyncRecursive(reportDir);
			const jsonReport = {
			mode: MODE_STRICT ? "strict" : MODE_REPORT ? "report" : "default",
			filesScanned: files.length,
			canonicalSeen,
			exceptionsApplied: exceptionsFound.length,
			violations,
			result: violations.length > 0 ? "FAIL" : "PASS",
			generatedAt: new Date().toISOString(),
		};
		writeFileSync(join(reportDir, "brand-gate-report.json"), JSON.stringify(jsonReport, null, 2));

		const mdLines = [];
		mdLines.push("# Relatório do Brand Gate — Buddy Shark");
		mdLines.push(`Gerado em: ${new Date().toISOString()}`);
		mdLines.push(`Modo: ${MODE_STRICT ? "strict (CI)" : MODE_REPORT ? "report (auditoria)" : "padrão"}`);
		mdLines.push(`Arquivos escaneados: ${files.length}`);
		mdLines.push(`Vazamentos proibidos: ${violations.length}`);
		mdLines.push(`Resultado: ${violations.length > 0 ? "FAIL" : "PASS"}`);
		mdLines.push("");
		if (violations.length > 0) {
			mdLines.push("## Violações");
			mdLines.push("| Caminho | Linha | Termo | Categoria | Contexto |");
			mdLines.push("|---------|-------|-------|-----------|----------|");
			for (const v of violations) {
				mdLines.push(
					`| ${relative(REPO_ROOT, v.file)} | ${v.line} | ${v.term} | ${v.category} | ${v.context.slice(0, 100)} |`
				);
			}
		}
		writeFileSync(join(reportDir, "brand-gate-report.md"), mdLines.join("\n"));
	} catch (err) {
		console.error(`[brand-check] não foi possível gravar relatório: ${err.message}`);
	}
}

function mkdirSyncRecursive(dir) {
	const parts = dir.split(join.sep);
	let acc = "";
	for (const p of parts) {
		acc = acc ? join(acc, p) : p;
		try {
			mkdirSync(acc);
		} catch {}
	}
}


// ---------------------------------------------------------------
// Código de saída
// ---------------------------------------------------------------
if (MODE_STRICT && violations.length > 0) {
	process.exit(1);
}

process.exit(0);
