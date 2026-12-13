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
import type { RuntimeAdapter, RuntimeCapabilities, TerminalProcess } from "@/shared/buddy-contracts";
import type { DetectionResult, RuntimeAdapterInstance } from "@/adapter-registry";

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
		const base: RuntimeCapabilities = {
			acp: false,
			apiHttp: false,
			sdk: false,
			cliStructured: false,
			pty: this.#pty,
			streaming: false,
			auth: false,
			cancellation: true,
			files: false,
			modelSelection: false,
		};
		if (!this.#detected || !this.#available) {
			return base;
		}
		// Terminal simples: apenas PTY (quando selecionado) e cancelamento.
		// Chat estruturado só é liberado após provar protocolo estável.
		if (!this.#protocolStable) {
			return base;
		}
		return {
			...base,
			cliStructured: true,
			streaming: true,
		};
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
			adapterType: this.#adapterType,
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
		});

		const now = new Date().toISOString();
		const processState: ManagedProcess = {
			pid: typeof child.pid === "number" ? child.pid : null,
			command: this.#executable,
			args: this.#args,
			cwd: this.#cwd,
			env: this.#env,
			pty: this.#pty,
			status: "starting",
			startedAt: now,
			finishedAt: null,
			exitCode: null,
			stdoutLines: 0,
			stderrLines: 0,
		};
		this.#process = processState;

		const controller = new AbortController();
		this.#abortController = controller;

		const onStdout = (chunk: Buffer | string) => {
			processState.stdoutLines += 1;
			this.#handleOutput(String(chunk), "stdout", processState);
		};
		const onStderr = (chunk: Buffer | string) => {
			processState.stderrLines += 1;
			this.#handleOutput(String(chunk), "stderr", processState);
		};

		child.stdout?.on("data", onStdout);
		child.stderr?.on("data", onStderr);

		child.on("error", (error) => {
			processState.status = "error";
			this.#emitEvent("error", { error: error.message });
		});

		child.on("exit", (code, signal) => {
			processState.status = "done";
			processState.finishedAt = new Date().toISOString();
			processState.exitCode = typeof code === "number" ? code : null;
			if (signal) {
				this.#emitEvent("stopped", { signal });
			} else {
				this.#emitEvent("exit", { code: processState.exitCode });
			}
			this.#process = null;
			this.#abortController = null;
		});

		processState.status = "running";
		return this.#toTerminalProcess(processState);
	}

	async stop(): Promise<void> {
		if (!this.#process || !this.#abortController) {
			return;
		}
		this.#abortController.abort();
		this.#process.status = "stopped";
		this.#process.finishedAt = new Date().toISOString();
		try {
			process.kill(this.#process.pid ?? -1);
		} catch {
			// ignorar se já finalizado
		}
		this.#process = null;
		this.#abortController = null;
		this.#emitEvent("stopped", {});
	}

	async restart(): Promise<TerminalProcess> {
		await this.stop();
		return this.start();
	}

	getProcess(): TerminalProcess | null {
		return this.#process ? this.#toTerminalProcess(this.#process) : null;
	}

	// -----------------------------------------------------------------------
	// Eventos (assinatura compatível com consumidores de terminal)
	// -----------------------------------------------------------------------

	private #listeners = new Set<(event: { type: string; payload?: unknown }) => void>();

	onEvent(listener: (event: { type: string; payload?: unknown }) => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	private #emitEvent(type: string, payload?: unknown): void {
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

	private #handleOutput(text: string, stream: "stdout" | "stderr", state: ManagedProcess): void {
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

	private #parseLine(line: string): ParsedLine {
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
				error: `JSON inválido: ${error instanceof Error ? error.message : String(error)}`,
			};
		}
		try {
			const data = this.#jsonSchema.parse(parsed);
			return { ok: true, data };
		} catch (error) {
			return {
				ok: false,
				error: `schema inválido: ${error instanceof Error ? error.message : String(error)}`,
			};
		}
	}

	// -----------------------------------------------------------------------
	// Helpers
	// -----------------------------------------------------------------------

	private async #executableExists(path: string): Promise<boolean> {
		try {
			const { access, constants } = await this.#importFs();
			await access(path, constants.X_OK);
			return true;
		} catch {
			return false;
		}
	}

	// Dynamic import: child_process/fs are Node built-ins not guaranteed in
	// renderer (Electron/Bun) contexts; static import would break the build
	// where these modules are absent. Resolved at runtime instead.
	private async #importChildProcess() {
		const mod = await import("child_process");
		return { spawn: mod.spawn };
	}

	// Dynamic import: fs is a Node built-in not guaranteed in renderer
	// (Electron/Bun) contexts; static import would break the build where this
	// module is absent. Resolved at runtime instead.
	private async #importFs() {
		const mod = await import("fs");
		return { access: mod.access, constants: mod.constants };
	}

	private #toTerminalProcess(state: ManagedProcess): TerminalProcess {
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
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createGenericAdapter(options: GenericAdapterOptions): GenericAdapter {
	return new GenericAdapter(options);
}
