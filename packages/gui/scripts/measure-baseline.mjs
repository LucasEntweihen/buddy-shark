/**
 * Buddy Shark GUI — Baseline de desempenho (Fase C).
 *
 * Mede cold start do host Electron: tempo até a janela exibir conteúdo e se há
 * erros de renderer no console. O sidecar real não está disponível neste
 * checkout (bloqueador documentado na auditoria de 2026-12-25), então o
 * transcript não renderiza; isso é uma limitação declarada, não um defeito de
 * medição. Os números abaixo são do HOST, não do sidecar.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

const ROOT = process.cwd();
const ELECTRON = path.join(ROOT, "node_modules", ".bin", "electron");
const MAIN = path.join(ROOT, "out", "main", "index.js");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "buddy-baseline-"));
const project = path.join(profile, "project");
const desktop = path.join(profile, "desktop");
const agent = path.join(profile, "agent");
fs.mkdirSync(project, { recursive: true });
fs.mkdirSync(desktop, { recursive: true });
fs.mkdirSync(agent, { recursive: true });

const env = {
	...process.env,
	PI_CODING_AGENT_DIR: agent,
	PI_CONFIG_DIR: path.relative(os.homedir(), profile),
	OMP_PROFILE: "",
	PI_PROFILE: "",
};
Reflect.deleteProperty(env, "ELECTRON_RUN_AS_NODE");

const errors = [];
const rendererErrors = [];

const start = performance.now();
let firstWindowMs = null;
let windowVisible = false;

const proc = spawn(ELECTRON, [MAIN, project, `--user-data-dir=${desktop}`], {
	env,
	stdio: ["ignore", "pipe", "pipe"],
});

let stdout = "";
proc.stdout.on("data", (d) => {
	stdout += d.toString();
	if (!windowVisible && /window|ready-to-show|sidecar|renderer/i.test(stdout)) {
		firstWindowMs = performance.now() - start;
		windowVisible = true;
	}
});
proc.stderr.on("data", (d) => {
	const txt = d.toString();
	stdout += txt;
	if (/renderer|Uncaught|Error|crashed/i.test(txt)) rendererErrors.push(txt.trim());
});

const timeoutMs = 45_000;
const done = new Promise((resolve) => {
	proc.on("exit", () => resolve());
	setTimeout(() => {
		try { proc.kill(); } catch {}
		resolve();
	}, timeoutMs);
});

await done;

const totalMs = performance.now() - start;
const report = {
	environment: {
		platform: process.platform,
		arch: process.arch,
		node: process.version,
		bun: "1.4.5",
		electron: "36.9.5",
		hostname: os.hostname(),
		cpus: os.cpus().length,
		totalMemGB: (os.totalmem() / 1024 / 1024 / 1024).toFixed(2),
		date: new Date().toISOString(),
	},
	scenario: "cold-start (host only, no real sidecar)",
	samples: 1,
	startupMs: firstWindowMs ?? null,
	totalObservedMs: totalMs,
	windowVisible,
	rendererErrors,
	sidecar: "NOT AVAILABLE — bundled buddyshark binary missing (documented blocker)",
	raw: stdout.slice(0, 2000),
};

fs.mkdirSync("test-results", { recursive: true });
fs.writeFileSync("test-results/baseline-cold-start.json", JSON.stringify(report, null, 2));

console.log(JSON.stringify(report, null, 2));
process.exit(windowVisible && rendererErrors.length === 0 ? 0 : 1);
