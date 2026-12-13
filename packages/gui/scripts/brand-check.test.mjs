#!/usr/bin/env node
/**
 * Testes de integração do brand-check.mjs.
 * Exercita o programa real contra fixtures e uma árvore completa.
 */

import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = fileURLToPath(new URL(".", import.meta.url));
const BRAND_CHECK = join(SCRIPT_DIR, "brand-check.mjs");

let failures = 0;

function assert(condition, desc) {
	if (condition) {
		console.log(`  PASS: ${desc}`);
	} else {
		console.log(`  FAIL: ${desc}`);
		failures += 1;
	}
}

function runBrandCheck(root, extraArgs = []) {
	try {
		const out = execFileSync("bun", [BRAND_CHECK, "--root", root, ...extraArgs], {
			cwd: SCRIPT_DIR,
			encoding: "utf8",
			maxBuffer: 10 * 1024 * 1024,
		});
		return { code: 0, stdout: out };
	} catch (err) {
		return { code: err.status ?? 1, stdout: err.stdout ?? String(err) };
	}
}

function makeFixtureTree(files) {
	const root = mkdtempSync(join(tmpdir(), "brand-check-"));
	for (const [rel, content] of Object.entries(files)) {
		const full = join(root, rel);
		mkdirSync(join(full, ".."), { recursive: true });
		writeFileSync(full, content, "utf8");
	}
	return root;
}

// ---------------------------------------------------------------
// 1. Variantes de escrita dos termos antigos
// ---------------------------------------------------------------
{
	console.log("\n1. Variantes de escrita dos termos antigos");
	const root = makeFixtureTree({
		"packages/gui/src/Component.tsx": 'export const name = "OhMyShark";',
		"packages/gui/src/other.ts": 'export const slug = "oh-my-shark";',
		"packages/gui/src/config.json": JSON.stringify({ id: "oh_my_shark" }),
		"packages/gui/src/styles.css": "--omsk-border: 1px;",
		"packages/gui/src/i18n.ts": 'export const t = "Oh My Shark";',
		"packages/gui/src/workflow.mjs": "const omp = true;",
		"packages/gui/src/pascal.ts": "const CosmoSky = 1;",
		"packages/gui/src/camel.ts": "const ohMyPi = 1;",
		"packages/gui/src/compact.ts": "const ohmypi = 1;",
		"packages/gui/src/UPPER.ts": "const OHMS = 1;",
		"packages/gui/src/mixed.ts": "const Omsk = 1;",
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "deve falhar no strict com termos antigos");
	assert(res.stdout.includes("OhMyShark"), "detecta OhMyShark");
	assert(res.stdout.includes("oh-my-shark"), "detecta oh-my-shark");
	assert(res.stdout.includes("oh_my_shark"), "detecta oh_my_shark");
	assert(res.stdout.includes("Oh My Shark"), "detecta Oh My Shark");
	assert(res.stdout.includes("omp"), "detecta omp");
	assert(res.stdout.includes("CosmoSky"), "detecta CosmoSky");
	assert(res.stdout.includes("ohMyPi"), "detecta ohMyPi");
	assert(res.stdout.includes("ohmypi"), "detecta ohmypi");
	assert(res.stdout.includes("OHMS"), "detecta OHMS");
	assert(res.stdout.includes("Omsk"), "detecta Omsk");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 2. Termo dentro de palavra não relacionada (falso positivo)
// ---------------------------------------------------------------
{
	console.log("\n2. Termo dentro de palavra não relacionada");
	const root = makeFixtureTree({
		"packages/gui/src/unrelated.ts": "const compass = 1; const rome = 2; const stomp = 3;",
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 0, "não deve flagar compass/rome/stomp como marca antiga");
	assert(!res.stdout.includes("compass"), "compass não é vazamento");
	assert(!res.stdout.includes("stomp"), "stomp não é vazamento");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 3. Exceção de licença/proveniência legal (LICENSE)
// ---------------------------------------------------------------
{
	console.log("\n3. Exceção de licença/proveniência legal");
	const root = makeFixtureTree({
		"LICENSE": "Copyright OhMyShark 2026",
		"packages/gui/src/Component.tsx": 'export const name = "Buddy Shark";',
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 0, "LICENSE com marca antiga é exceção legal permitida");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 4. Sem exceção válida → vazamento rejeitado
// ---------------------------------------------------------------
{
	console.log("\n4. Sem exceção válida, vazamento é rejeitado");
	const root = makeFixtureTree({
		"packages/gui/src/Component.tsx": 'export const name = "OhMyShark";',
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "sem exceção válida, vazamento é rejeitado");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 5. ohms sem exceção é rejeitado (simula exceção expirada/ausente)
// ---------------------------------------------------------------
{
	console.log("\n5. ohms sem exceção é rejeitado");
	const root = makeFixtureTree({
		"packages/gui/src/old.ts": 'export const name = "ohms";',
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "ohms sem exceção é rejeitado");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 6. Arquivo fora de packages/gui detectado
// ---------------------------------------------------------------
{
	console.log("\n6. Arquivo fora de packages/gui detectado");
	const root = makeFixtureTree({
		"README.md": "# OhMyShark",
		"site/src/App.tsx": 'export const repo = "oh-my-shark";',
		"docs/old.md": "OMP é antigo",
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "detecta vazamento fora de packages/gui");
	assert(res.stdout.includes("README.md"), "detecta em README.md");
	assert(res.stdout.includes("oh-my-shark"), "detecta oh-my-shark em site/");
	assert(res.stdout.includes("OMP"), "detecta OMP em docs/");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 7. Conteúdo em arquivo oculto detectado
// ---------------------------------------------------------------
{
	console.log("\n7. Conteúdo em arquivo oculto detectado");
	const root = makeFixtureTree({
		".ohmsrc": 'export const config = "OhMyShark";',
		".config/omskrc": "omsk config",
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "detecta vazamento em arquivos ocultos");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 8. Buddy Shark canônico NÃO é proibido
// ---------------------------------------------------------------
{
	console.log("\n8. Buddy Shark canônico não é flagrado");
	const root = makeFixtureTree({
		"packages/gui/src/Component.tsx": 'export const name = "Buddy Shark";',
		"packages/gui/src/slug.ts": "export const slug = 'buddy-shark';",
		"packages/gui/src/scope.ts": 'export const scope = "@buddyshark/gui";',
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 0, "Buddy Shark canônico não gera violação");
	assert(!res.stdout.includes("VIOLAÇÕES"), "não há violações para Buddy Shark");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 9. Regressão: root README ou workflow reintroduz marca antiga
// ---------------------------------------------------------------
{
	console.log("\n9. Regressão: README/workflow com marca antiga falha");
	const root = makeFixtureTree({
		"README.md": "# OhMyShark — instalação",
		".github/workflows/ci.yml": "name: OhMyShark CI\nrun: curl https://ohmyshark.vercel.app",
	});
	const res = runBrandCheck(root, ["--strict"]);
	assert(res.code === 1, "README com OhMyShark falha");
	assert(res.stdout.includes("OhMyShark"), "detecta OhMyShark no README");
	assert(res.stdout.includes("ohmyshark"), "detecta ohmyshark no workflow");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
// 10. Modo report gera relatórios
// ---------------------------------------------------------------
{
	console.log("\n10. Modo report gera relatórios");
	const root = makeFixtureTree({
		"packages/gui/src/old.ts": 'export const name = "ohms";',
	});
	const res = runBrandCheck(root, ["--report"]);
	assert(res.code === 0, "modo report sai com 0");
	rmSync(root, { recursive: true, force: true });
}

// ---------------------------------------------------------------
console.log(`\n${failures === 0 ? "TODOS OS TESTES PASSARAM" : failures + " TESTE(S) FALHARAM"}`);
process.exit(failures > 0 ? 1 : 0);
