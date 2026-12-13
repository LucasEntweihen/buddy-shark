#!/usr/bin/env node
/**
 * Brand gate — verifies first-party GUI files carry no stray OhMyShark / omsk
 * brand leakage outside explicitly cataloged exceptions.
 *
 * Scoped terms (visible brand surface, all case/format variants):
 *   ohmy-shark, ohmyshark, OhMyShark, oh-my-shark (product name)
 *   omsk (brand name; but config dir `.omsk` / `ohms` legacy alias are allowed
 *     when they are pure paths, not product-facing prose)
 *
 * Scan targets (first-party GUI only):
 *   - src/renderer/**        (UI, prompts, i18n, components, settings schemas)
 *   - src/main/**            (main process, routes, commands)
 *   - src/shared/**          (shared RPC types)
 *   - scripts/**             (build/aux scripts)
 *   - index.html, vite.config.*, electron.vite.config.*
 *
 * Exceptions (explicitly cataloged, each with a justification + source):
 *   - copyright / LICENSE / NOTICE text
 *   - SBOM / provenance / upstream attribution (third-party notices)
 *   - migration routine source (legacy `ohms`/`oh-my-pi` references kept for
 *     the user-facing migration path — not new brand surface)
 *   - external user-facing tool names invoked by the user (`omsk`, `ohms`,
 *     `oh-my-pi` CLI binary invocations in docs/commands)
 *   - repository URLs / install URLs that name the upstream project
 *
 * Exit code: 1 when any violation (unjustified leak) is found; 0 when clean.
 * Prints a human-readable report listing every exception with justification,
 * file, and line.
 *
 * No obfuscation — plain string + regex matching.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = fileURLToPath(new URL(".", import.meta.url));
const GUI_ROOT = join(SCRIPT_DIR, "..");
const ROOT = join(GUI_ROOT, "..");

// First-party GUI roots to scan.
const SCAN_DIRS = [
	join(GUI_ROOT, "src"),
	join(GUI_ROOT, "scripts"),
];
const SCAN_FILES = [
	join(GUI_ROOT, "index.html"),
	join(GUI_ROOT, "vite.config.ts"),
	join(GUI_ROOT, "electron.vite.config.ts"),
];

// Extensions considered scannable source/docs.
const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".html", ".css", ".md"]);

// Paths/files never scanned (build artifacts, node_modules, git).
const SKIP_NAMES = new Set([
	"node_modules",
	".git",
	"dist",
	"out",
	"resources",
	".vite",
	"node_modules",
]);

// Forbidden terms (brand surface). Each entry: { pattern, label }.
// Matching is case-insensitive on the lowercase form; case variants are
// derived automatically. Word-boundary aware where the term allows.
const TERMS = [
	{ pattern: "ohmy-shark", label: "oh-my-shark" },
	{ pattern: "ohmyshark", label: "ohmyshark" },
	{ pattern: "oh-my-shark", label: "oh-my-shark" },
	{ pattern: "ohmyshark", label: "ohmyshark" },
	{ pattern: "omsk", label: "omsk" },
];

// An "exception marker" is a comment token on the same line that vouches the
// match is cataloged and justified. Format: `brand-ok:<justification short>`.
// Example: `// brand-ok: copyright notice in LICENSE header`.
const EXCEPTION_MARKER = /brand-ok\s*:\s*([^\n]+)/;

/** Build case-insensitive regexes for each term. */
function termRegex(term) {
	// Escape regex metacharacters.
	const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	// Word boundary for "omsk" to avoid matching inside other words like
	// "component", but allow it when followed by path separators/dots
	// (config dirs, protocol schemes). We still flag raw prose usage.
	if (term === "omsk") {
		return new RegExp(`\\b${esc}\\b`, "gi");
	}
	return new RegExp(esc, "gi");
}

const TERM_RE = Object.fromEntries(TERMS.map((t) => [t.pattern, termRegex(t.pattern)]));

/** Collect scannable files under a dir. */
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
		if (e.isDirectory()) {
			collect(full, out);
		} else if (e.isFile()) {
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

// Dedup & sort.
const uniqueFiles = [...new Set(files)].sort();

/** Read file text safely. */
function readText(p) {
	try {
		return readFileSync(p, "utf8");
	} catch {
		return "";
	}
}

/** Determine if a match at a given line is exception-marked. */
function exceptionJustification(line) {
	const m = line.match(EXCEPTION_MARKER);
	if (!m) return null;
	return m[1].trim();
}

/** Is the matched term part of an allowed config-dir / path usage? */
function isPathUsage(line, matchStart, matchEnd, term) {
	if (term !== "omsk") return false;
	const before = line.slice(0, matchStart);
	const after = line.slice(matchEnd);
	// `.omsk`, `~/.omsk`, `omsk.exe`, `omsk://`, `ohms://` etc. are path /
	// protocol / binary references, allowed as config/infra usage.
	return /(\.omsk\b|omsk\.exe\b|omsk:\/\/\/|ohms:\/\/\/|\bomsk\b\.(exe|dmg|app)\b)/.test(
		before + after,
	);
}

const violations = []; // { file, line, col, term, matched, lineText }
const exceptions = []; // { file, line, term, matched, justification, lineText }

for (const file of uniqueFiles) {
	const text = readText(file);
	if (!text) continue;
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		for (const { pattern, label } of TERMS) {
			const re = TERM_RE[pattern];
			let m;
			while ((m = re.exec(line)) !== null) {
				const start = m.index;
				const end = re.lastIndex;
				const matched = m[0];

				// Check for exception marker on this line.
				const justification = exceptionJustification(line);
				if (justification) {
					exceptions.push({
						file,
						line: i + 1,
						term: label,
						matched,
						justification,
						lineText: line.trim(),
					});
					continue;
				}

				// Path/infra usage of `omsk` is allowed (config dir, binary,
				// protocol scheme).
				if (isPathUsage(line, start, end, pattern)) continue;

				violations.push({
					file,
					line: i + 1,
					col: start + 1,
					term: label,
					matched,
					lineText: line.trim(),
				});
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
		report.push(
			`  ${relative(GUI_ROOT, e.file)}:${e.line}  [${e.term}] "${e.matched}"\n    justification: ${e.justification}\n    source: ${e.lineText}`,
		);
	}
	report.push("");
}

if (violations.length > 0) {
	report.push("--- VIOLATIONS (brand leaks outside cataloged exceptions) ---");
	for (const v of violations) {
		report.push(
			`  ${relative(GUI_ROOT, v.file)}:${v.line}:${v.col}  [${v.term}] "${v.matched}"\n    ${v.lineText}`,
		);
	}
	report.push("");
	report.push("RESULT: FAIL — unjustified brand leakage detected. Add a `brand-ok:`");
	report.push("justification comment on the offending line, or remove the brand term.");
	process.exitCode = 1;
} else {
	report.push("RESULT: PASS — no unjustified brand leakage.");
}

console.log(report.join("\n"));
