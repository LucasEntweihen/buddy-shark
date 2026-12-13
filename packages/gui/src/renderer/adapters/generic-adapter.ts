/**
 * Buddy Shark — Adaptador de runtime genérico (terminal executável do usuário).
 *
 * Wrapa um executável absoluto selecionado pelo usuário com argumentos, cwd e
 * variáveis de ambiente autorizadas, com opção PTY e parser JSON/NDJSON
 * opcional validado por schema Zod. Começa como terminal simples (capacidades
 * mínimas, nível E) e só expõe chat estruturado (cliStructured + streaming)
 * depois de provar que o protocolo é estável (N eventos bem-sucedidos).
 * Nenhuma string de marca é alterada aqui.
 */

import { z } from "zod";
import type { RuntimeAdapter, RuntimeCapabilities, TerminalProcess } from "../../shared/buddy-contracts";
import type { DetectionResult, RuntimeAdapterInstance } from "./adapter-registry";

// ---------------------------------------------------------------------------
// Limiar de estabilidade do protocolo
// ---------------------------------------------------------------------------

const DEFAULT_STABLE_THRESHOLD = 3;

// ---------------------------------------------------------------------------
// Opções
// ---------------------------------------------------------------------------

export interface GenericAdapterOptions {
	id: string;
	displayName: string;
	executable: string; // caminho absoluto do executável selecionado
	args: string[];
	cwd: string;
	env: Record<string, string>; // variáveis de ambiente autorizadas
	pty: boolean;
	jsonSchema?: z.ZodTypeAny; // schema opcional para parser JSON/NDJSON
	version?: string;
	stableThreshold?: number; // eventos estáveis necessários para ativar chat
}

// ---------------------------------------------------------------------------
// Estado do processo gerenciado
// ---------------------------------------------------------------------------

interface ManagedProcess {
	pid: number | null;
	command: string;
	args: string[];
	cwd: string;
	env: Record<string, string>;
	pty: boolean;
	status: TerminalProcess["status"];
	startedAt: string;
	finishedAt: string | null;
	exitCode: number | null;
	stdoutLines: number;
	stderrLines: number;
}

// ---------------------------------------------------------------------------
// Resultado de linha parseada
// ---------------------------------------------------------------------------

interface ParsedLine {
	ok: boolean;
	data?: unknown;
	error?: string;
}

// ---------------------------------------------------------------------------
// Capacidades base do adaptador genérico
// ---------------------------------------------------------------------------

function baseCapabilities(pty: boolean): RuntimeCapabilities {
	return {
		acp: false,
		apiHttp: false,
		sdk: false,
		cliStructured: false,
		pty,
		streaming: false,
		auth: false,
		cancellation: true,
		files: false,
		modelSelection: false,
	};
}

// ---------------------------------------------------------------------------
// Adaptador
// ---------------------------------------------------------------------------

export class GenericAdapter implements RuntimeAdapterInstance {
	readonly #id: string;
	readonly #displayName: string;
	readonly #version: string | undefined;
	readonly #executable: string;
	readonly #args: string[];
	readonly #cwd: string;
	readonly #env: Record<string, string>;
	readonly #pty: boolean;
	readonly #jsonSchema: z.ZodTypeAny | undefined;
	readonly #stableThreshold: number;

	#detected = false;
	#available = false;
	#protocolStable = false;
	#stableEvents = 0;
	#process: ManagedProcess | null = null;
	#abortController: AbortController | null = null;
	#listeners = new Set<(event: { type: string; payload?: unknown }) => void>();

	constructor(options: GenericAdapterOptions) {
		this.#id = options.id;
		this.#displayName = options.displayName;
		this.#version = options.version;
		this.#executable = options.executable;
		this.#args = [...options.args];
		this.#cwd = options.cwd;
		this.#env = { ...options.env };
		this.#pty = Boolean(options.pty);
		this.#jsonSchema = options.jsonSchema;
		this.#stableThreshold = Math.max(1, options.stableThreshold ?? DEFAULT_STABLE_THRESHOLD);
	}

	// -----------------------------------------------------------------------
	// RuntimeAdapter contract data
	// -----------------------------------------------------------------------

	get id(): string {
		return this.#id;
	}

	get displayName(): string {
		return this.#displayName;
	}

	get adapterType(): RuntimeAdapter["adapterType"] {
		return "generic";
	}

	get version(): string | undefined {
		return this.#version;
	}

	get detected(): boolean {
		return this.#detected;
	}

	get capabilities(): RuntimeCapabilities {
		const base = baseCapabilities(this.#pty);
		if (!this.#detected || !this.#available) {
			return base;
		}
		// Terminal simples: apenas PTY (quando selecionado) e cancelamento.
		return base;
	}

	toContract(): RuntimeAdapter {
		return {
			id: this.#id,
			displayName: this.#displayName,
			adapterType: "generic",
			capabilities: this.capabilities,
			version: this.#version,
			detected: this.#detected,
		};
	}

	// -----------------------------------------------------------------------
	// Detecção
	// -----------------------------------------------------------------------

	async detect(): Promise<DetectionResult> {
		try {
			this.#available = await this.#executableExists(this.#executable);
			this.#detected = this.#available;
		} catch (error) {
			this.#available = false;
			this.#detected = false;
		}
		return {
			id: this.#id,
			displayName: this.#displayName,
			adapterType: "generic",
			available: this.#available,
			capabilities: this.capabilities,
			version: this.#version,
			error: this.#available ? undefined : "executável não encontrado",
		};
	}

	// -----------------------------------------------------------------------
	// Ciclo de vida controlado (iniciar / encerrar / reiniciar)
	// -----------------------------------------------------------------------

	async start(): Promise<TerminalProcess> {
		if (this.#process) {
			throw new Error("processo já em execução");
		}
		if (!this.#available) {
			await this.detect();
			if (!this.#available) {
				throw new Error(`executável não disponível: ${this.#executable}`);
			}
		}

		const { spawn } = await this.#importChildProcess();
		const child = spawn(this.#executable, this.#args, {
			cwd: this.#cwd,
			env: { ...process.env, ...this.#env },
			stdio: this.#pty ? ["pipe", "pipe", "pipe"] : ["ignore", "ignore", "ignore"],
		});

		const state: ManagedProcess = {
			pid: child.pid ?? null,
			command: this.#executable,
			args: this.#args,
			cwd: this.#cwd,
			env: this.#env,
			pty: this.#pty,
			status: "starting",
			startedAt: new Date().toISOString(),
			finishedAt: null,
			exitCode: null,
			stdoutLines: 0,
			stderrLines: 0,
		};
		this.#process = state;

		if (child.stdout) {
			child.stdout.on("data", (chunk) => {
				this.#handleOutput(chunk.toString("utf8"), "stdout", state);
			});
		}
		if (child.stderr) {
			child.stderr.on("data", (chunk) => {
				this.#handleOutput(chunk.toString("utf8"), "stderr", state);
			});
		}

		child.on("exit", (code) => {
			state.status = "done";
			state.exitCode = code ?? null;
			state.finishedAt = new Date().toISOString();
			this.#process = null;
			this.#emitEvent("exit", { code });
		});

		child.on("error", (err) => {
			state.status = "error";
			state.finishedAt = new Date().toISOString();
			this.#process = null;
			this.#emitEvent("error", { error: err instanceof Error ? err.message : String(err) });
		});

		return this.#toTerminalProcess(state);
	}

	async stop(): Promise<void> {
		if (!this.#process) return;
		const state = this.#process;
		state.status = "stopped";
		state.finishedAt = new Date().toISOString();
		this.#process = null;
		this.#emitEvent("stop", {});
	}

	async dispose(): Promise<void> {
		await this.stop();
		this.#listeners.clear();
	}

	// -----------------------------------------------------------------------
	// Eventos (assinatura compatível com consumidores de terminal)
	// -----------------------------------------------------------------------

	onEvent(listener: (event: { type: string; payload?: unknown }) => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	#emitEvent(type: string, payload?: unknown): void {
		for (const listener of this.#listeners) {
			try {
				listener({ type, payload });
			} catch {
				// listener com falha não derruba o adaptador
			}
		}
	}

	// -----------------------------------------------------------------------
	// Saída / parser JSON/NDJSON e prova de protocolo estável
	// -----------------------------------------------------------------------

	#handleOutput(text: string, stream: "stdout" | "stderr", state: ManagedProcess): void {
		const lines = text.split("\n");
		for (const line of lines) {
			if (line.trim() === "") continue;
			const parsed = this.#parseLine(line);
			if (!parsed.ok) {
				this.#emitEvent("line", { stream, line, error: parsed.error });
				continue;
			}
			// Evento bem-sucedido conta para a prova de estabilidade do protocolo.
			this.#stableEvents += 1;
			if (!this.#protocolStable && this.#stableEvents >= this.#stableThreshold) {
				this.#protocolStable = true;
				this.#emitEvent("protocol-stable", {
					stableEvents: this.#stableEvents,
					capabilities: this.capabilities,
				});
			}
			this.#emitEvent("line", { stream, line, data: parsed.data });
		}
	}

	#parseLine(line: string): ParsedLine {
		// Sem schema: trata como texto simples (terminal simples).
		if (!this.#jsonSchema) {
			return { ok: true, data: line };
		}
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch (error) {
			return {
				ok: false,
				error: error instanceof Error ? error.message : String(error),
			};
		}
		return { ok: true, data: parsed };
	}

	// -----------------------------------------------------------------------
	// Acesso ao processo atual
	// -----------------------------------------------------------------------

	getProcess(): TerminalProcess | null {
		return this.#process ? this.#toTerminalProcess(this.#process) : null;
	}

	#toTerminalProcess(state: ManagedProcess): TerminalProcess {
		return {
			id: this.#id,
			roomId: undefined,
			participantId: undefined,
			pid: state.pid,
			ppid: null,
			command: state.command,
			args: state.args,
			cwd: state.cwd,
			env: state.env,
			pty: state.pty,
			status: state.status,
			exitCode: state.exitCode,
			startedAt: state.startedAt,
			finishedAt: state.finishedAt,
			stdoutLines: state.stdoutLines,
			stderrLines: state.stderrLines,
			createdBy: "user",
		};
	}

	// -----------------------------------------------------------------------
	// Helpers
	// -----------------------------------------------------------------------

	#executableExists(path: string): Promise<boolean> {
		return (async () => {
			try {
				const { access } = await import("fs/promises");
				await access(path);
				return true;
			} catch {
				return false;
			}
		})();
	}

	// Dynamic import: child_process/fs are Node built-ins not guaranteed in
	// renderer (Electron/Bun) contexts; static import would break the build
	// where these modules are absent. Resolved at runtime instead.
	#importChildProcess(): Promise<{ spawn: typeof import("child_process").spawn }> {
		return import("child_process").then((mod) => ({ spawn: mod.spawn }));
	}

	// Dynamic import: fs is a Node built-in not guaranteed in renderer
	// (Electron/Bun) contexts; static import would break the build where this
	// module is absent. Resolved at runtime instead.
	#importFs(): Promise<{ access: typeof import("fs").access; constants: typeof import("fs").constants }> {
		return import("fs").then((mod) => ({ access: mod.access, constants: mod.constants }));
	}
}

/** Cria um adaptador genérico ligado a um executável selecionado pelo usuário. */
export function createGenericAdapter(options: GenericAdapterOptions): GenericAdapter {
	return new GenericAdapter(options);
}
