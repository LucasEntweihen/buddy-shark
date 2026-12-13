#!/usr/bin/env node
/**
 * Testes para o brand-check.mjs.
 * Verifica que strings de marca antiga são detectadas e que strings
 * técnicas/omsk isoladas não são marcadas como vazamento.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

// Simular a lógica do brand-check para testes rápidos
const OLD_BRAND_SUBSTR = ["ohmyshark", "ohmy-shark", "OhMyShark"]; // brand-ok: strings de marca antiga usadas para testar detecção do brand-check

function isOldBrandLine(line) {
	return OLD_BRAND_SUBSTR.some(s => line.includes(s));
}

function isOmskTechnical(line, matchIndex, matchedLength) {
	if (isOldBrandLine(line)) return false;
	const before = line.slice(Math.max(0, matchIndex - 1));
	const after = line.slice(matchIndex + matchedLength);
	const alnum = /[A-Za-z0-9_]/;
	if (alnum.test(before.slice(-1)) || alnum.test(after[0])) return true;
	return false;
}

// Casos de teste
const tests = [
	// [linha, esperadoVazamentoOmsk, descrição]
	['window.omsk.rpc.command({ type: "get_state" })', false, "window.omsk API preload"],
	['"--omsk-border"', false, "CSS token --omsk-border"],
	['"~/.omsk/agent.db"', false, "caminho config ~/.omsk"],
	['"omsk://"', false, "protocolo omsk://"],
	['"omsk.exe"', false, "binário omsk.exe"],
	['const name = "Buddy Shark"', false, "marca nova Buddy Shark (não é vazamento antiga)"],
	['const app = "OhMyShark"', true, "marca antiga OhMyShark"],
	['const slug = "ohmyshark"', true, "marca antiga ohmyshark"],
	['const link = "https://github.com/LucasEntweihen/oh-my-shark"', true, "URL antiga oh-my-shark"],
	['const name = "omsk"', false, "omsk isolado é técnico"],
	['const config = { omsk: {} }', false, "chave omsk em config técnica"],
];

let passed = 0;
let failed = 0;

for (const [line, expected, desc] of tests) {
	const hasOldBrand = isOldBrandLine(line);
	let omskVazamento = false;
	if (line.includes("omsk")) {
		const re = /\bomsk\b/gi;
		let m;
		while ((m = re.exec(line)) !== null) {
			if (!isOmskTechnical(line, m.index, m[0].length)) {
				omskVazamento = true;
				break;
			}
		}
	}
	const actual = hasOldBrand || omskVazamento;

	if (actual === expected) {
		passed++;
	} else {
		failed++;
		console.log(`FALHA: "${desc}" - linha: ${line} - esperado: ${expected}, obtido: ${actual}`);
	}
}

console.log(`\nTestes: ${passed} passou, ${failed} falhou`);
process.exit(failed > 0 ? 1 : 0);
