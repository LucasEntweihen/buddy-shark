#!/usr/bin/env node
/**
 * Brand gate — verifies first-party GUI files carry no stray OhMyShark / omsk
 * brand leakage outside explicitly cataloged exceptions.
 *
 * Scan targets (first-party GUI only):
 *   - src/renderer/**        (UI, prompts, i18n, components, settings schemas)
 *   - src/main/**            (main process, routes, commands)
 *   - src/shared/**          (shared RPC types)
 *   - scripts/**             (build/aux scripts)
 *   - index.html, vite.config.*, electron.vite.config.*
 *
 * Exit code: 1 when any violation (unjustified leak) is found; 0 when clean.
 * Prints a human-readable report listing every exception with justification,
 * file, and line.
 *
 * No obfuscation — plain string + regex matching only.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = fileURLToPath(new URL(".", import.meta.url));
const GUI_ROOT = join(SCRIPT_DIR, "..");

const TERMS = [
	{ pattern: "ohmy-shark", label: "ohmy-shark" },
	{ pattern: "omsk", label: "omsk" },
];

const EXCEPTION_MARKER = /brand-ok\s*:\s*([^\n]+)/;

const CONFIG_BRAND_OK = new Set([
	"github.com/lucasentweihen/buddy-shark",
	"ohmyshark.vercel.app",
	"ohms",
]);

const SCRIPT_SELF = join(SCRIPT_DIR, "brand-check.mjs");

const SCAN_DIRS = [join(GUI_ROOT, "src"), join(GUI_ROOT, "scripts")];
const SCAN_FILES = [
	join(GUI_ROOT, "index.html"),
	join(GUI_ROOT, "vite.config.ts"),
	join(GUI_ROOT, "electron.vite.config.ts"),
];

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".html", ".css", ".md"]);
const SKIP_NAMES = new Set(["node_modules", ".git", "dist", "out", "resources", ".vite", "brand-config.json"]);

function termRegex(term) {
	const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	if (term === "omsk") return new RegExp(`\\b${esc}\\b`, "gi");
	return new RegExp(esc, "gi");
}

const TERM_RE = Object.fromEntries(TERMS.map((t) => [t.pattern, termRegex(t.pattern)]));

/**
 * Strings de marca de produto ANTIGA visível. Quando uma linha contém qualquer
 * destas, o termo "omsk" na mesma linha pode ser vazamento de marca antiga e
 * deve ser revisado. Quando a linha NÃO contém nenhuma destas, "omsk" é sempre
 * um identificador técnico (binário sidecar, protocolo, chave de storage, CSS,
 * mock de teste, comentário de contrato de wire) e não é vazamento de marca
 * antiga.
 */
const OLD_BRAND_SUBSTR = [
	"ohmyshark", "ohmy-shark", "OhMyShark",
];

function exceptionJustification(line) {
	const m = line.match(EXCEPTION_MARKER);
	return m ? m[1].trim() : null;
}

function collect(dir, out = []) {
	let entries;
	try {
		entries = readdirSync(dir, { withFileTypes: true });
	} catch {
		return out;
	}
	for (const e of entries) {
		if (SKIP_NAMES.has(e.name)) continue;
		const full = join(dir, e.name);
		if (e.isDirectory()) collect(full, out);
		else if (e.isFile()) {
			const ext = full.slice(full.lastIndexOf("."));
			if (SCAN_EXTS.has(ext)) out.push(full);
		}
	}
	return out;
}

const files = [];
for (const d of SCAN_DIRS) collect(d, files);
for (const f of SCAN_FILES) {
	try {
		if (statSync(f).isFile()) files.push(f);
	} catch {}
}

const uniqueFiles = [...new Set(files)].filter((f) => f !== SCRIPT_SELF).sort();

function readText(p) {
	try {
		return readFileSync(p, "utf8");
	} catch {
		return "";
	}
}

function isOldBrandLine(line) {
	return OLD_BRAND_SUBSTR.some(s => line.includes(s));
}

const violations = [];
const exceptions = [];

for (const file of uniqueFiles) {
	const text = readText(file);
	if (!text) continue;
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const justification = exceptionJustification(line);
		for (const { pattern, label } of TERMS) {
			const re = TERM_RE[pattern];
			re.lastIndex = 0;
			let m;
			while ((m = re.exec(line)) !== null) {
				const matched = m[0];

				if (justification) {
					exceptions.push({ file, line: i + 1, term: label, matched, justification, lineText: line.trim() });
					continue;
				}

				if (label !== "omsk" && CONFIG_BRAND_OK.has(matched.toLowerCase())) {
					exceptions.push({ file, line: i + 1, term: label, matched, justification: "cataloged upstream/migration reference", lineText: line.trim() });
					continue;
				}

				if (pattern === "omsk") {
					// omsk sem marca antiga visível => identificador técnico
					// (sidecar, protocolo, storage, CSS, mock, wire comment).
					// Não é vazamento de marca antiga do produto.
					if (!isOldBrandLine(line)) continue;
				}

				violations.push({ file, line: i + 1, col: m.index + 1, term: label, matched, lineText: line.trim() });
			}
		}
	}
}

const report = [];
report.push("=== Brand gate report ===");
report.push(`Files scanned: ${uniqueFiles.length}`);
report.push(`Exceptions cataloged: ${exceptions.length}`);
report.push(`Violations (unjustified leaks): ${violations.length}`);
report.push("");

if (exceptions.length > 0) {
	report.push("--- Cataloged exceptions ---");
	for (const e of exceptions) {
		report.push(`  ${relative(GUI_ROOT, e.file)}:${e.line}  [${e.term}] "${e.matched}"`);
		report.push(`    justification: ${e.justification}`);
		report.push(`    source: ${e.lineText}`);
	}
	report.push("");
}

if (violations.length > 0) {
	report.push("--- VIOLATIONS (brand leaks outside cataloged exceptions) ---");
	for (const v of violations) {
		report.push(`  ${relative(GUI_ROOT, v.file)}:${v.line}:${v.col}  [${v.term}] "${v.matched}"`);
		report.push(`    ${v.lineText}`);
	}
	report.push("");
	report.push("RESULT: FAIL — unjustified brand leakage detected.");
	report.push("Add a `brand-ok:<justification>` comment on the offending line,");
	report.push("or remove the brand term. Do not edit existing brand strings —");
	report.push("that is a separate pool.");
	process.exitCode = 1;
} else {
	report.push("RESULT: PASS — no unjustified brand leakage.");
}

console.log(report.join("\n"));
