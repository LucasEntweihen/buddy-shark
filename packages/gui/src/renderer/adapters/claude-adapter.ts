/**
 * Buddy Shark — Adaptador de runtime para Claude Code.
 *
 * Usa a CLI do Claude Code (`claude`) e/ou o Agent SDK quando a versão
 * instalada expuser interface estruturada compatível. Na ausência de interface
 * estruturada, oferece execução em terminal/PTY marcada como modo terminal.
 * Não afirma suporte a ACP sem evidência testada.
 *
 * Nenhuma string de marca é alterada aqui.
 */

import type { RuntimeAdapter, RuntimeCapabilities } from "../../shared/buddy-contracts";

const DEFAULT_TIMEOUT_MS = 30_000;

// ---------------------------------------------------------------------------
// Transporte do adaptador Claude Code
// ---------------------------------------------------------------------------

export type ClaudeCommand =
	| { type: "spawn"; args?: string[]; cwd?: string; sessionId?: string }
	| { type: "input"; sessionId: string; message: string }
	| { type: "cancel"; sessionId: string }
	| { type: "status"; sessionId?: string };

export type ClaudeResponse = {
	ok: boolean;
	sessionId?: string;
	output?: string;
	error?: string;
	terminalMode?: boolean;
};

/** Transporte de execução: CLI estruturada, Agent SDK ou PTY/terminal. */
export type ClaudeTransport = (
	command: ClaudeCommand,
	timeoutMs?: number,
) => Promise<ClaudeResponse>;

// ---------------------------------------------------------------------------
// Opções
// ---------------------------------------------------------------------------

interface ClaudeAdapterOptions {
	id: string;
	displayName: string;
	version?: string;
	transport: ClaudeTransport;
	/** Quando verdadeiro, opera sem interface estruturada (modo terminal/PTY). */
	terminalMode?: boolean;
	/** Capacidades detectadas (sobrescreve os defaults por modo). */
	capabilities?: Partial<RuntimeCapabilities>;
}

// ---------------------------------------------------------------------------
// Adaptador
// ---------------------------------------------------------------------------

export class ClaudeAdapter {
	readonly #id: string;
	readonly #displayName: string;
	readonly #version: string | undefined;
	readonly #transport: ClaudeTransport;
	readonly #terminalMode: boolean;
	#detected = false;
	#started = false;
	#capabilities: RuntimeCapabilities;

	constructor(options: ClaudeAdapterOptions) {
		this.#id = options.id;
		this.#displayName = options.displayName;
		this.#version = options.version;
		this.#transport = options.transport;
		this.#terminalMode = options.terminalMode ?? false;

		const base: RuntimeCapabilities = {
			// ACP nunca é afirmado sem suporte testado.
			acp: false,
			apiHttp: false,
			sdk: !this.#terminalMode,
			cliStructured: !this.#terminalMode,
			pty: true,
			streaming: true,
			auth: true,
			cancellation: true,
			files: true,
			modelSelection: true,
		};
		this.#capabilities = { ...base, ...options.capabilities };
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
		return "cli";
	}

	get capabilities(): RuntimeCapabilities {
		return this.#capabilities;
	}

	get version(): string | undefined {
		return this.#version;
	}

	get detected(): boolean {
		return this.#detected;
	}

	/** Verdadeiro quando o adaptador roda em modo terminal/PTY (sem interface estruturada). */
	get terminalMode(): boolean {
		return this.#terminalMode;
	}

	toContract(): RuntimeAdapter {
		return {
			id: this.#id,
			displayName: this.#displayName,
			adapterType: "cli",
			capabilities: this.#capabilities,
			version: this.#version,
			detected: this.#detected,
		};
	}

	// -----------------------------------------------------------------------
	// Lifecycle
	// -----------------------------------------------------------------------

	/**
	 * Detecta a presença do Claude Code (CLI `claude` ou Agent SDK)
	 * consultando o transporte injetado com um comando leve de status.
	 */
	async detect(): Promise<boolean> {
		try {
			const response = await this.#transport({ type: "status" }, DEFAULT_TIMEOUT_MS);
			this.#detected = Boolean(response.ok);
		} catch {
			this.#detected = false;
		}
		return this.#detected;
	}

	async start(): Promise<void> {
		await this.detect();
		this.#started = true;
	}

	async stop(): Promise<void> {
		this.#started = false;
		this.#detected = false;
	}

	async dispose(): Promise<void> {
		await this.stop();
	}

	// -----------------------------------------------------------------------
	// Session / messaging
	// -----------------------------------------------------------------------

	async createSession(): Promise<string> {
		const response = await this.#transport(
			{ type: "spawn", sessionId: undefined },
			DEFAULT_TIMEOUT_MS,
		);
		if (!response.ok || !response.sessionId) {
			throw new Error(
				`Falha ao criar sessão Claude Code: ${response.error ?? "erro desconhecido"}`,
			);
		}
		return response.sessionId;
	}

	async sendMessage(message: string): Promise<void> {
		if (!this.#started) {
			throw new Error(
				"Adaptador Claude Code não iniciado. Chame start() antes de enviar mensagens.",
			);
		}
		const response = await this.#transport(
			{ type: "input", sessionId: "", message },
			DEFAULT_TIMEOUT_MS,
		);
		if (!response.ok) {
			throw new Error(
				`Falha ao enviar mensagem Claude Code: ${response.error ?? "erro desconhecido"}`,
			);
		}
	}

	async cancel(): Promise<void> {
		const response = await this.#transport({ type: "cancel", sessionId: "" }, DEFAULT_TIMEOUT_MS);
		if (!response.ok) {
			throw new Error(
				`Falha ao cancelar execução Claude Code: ${response.error ?? "erro desconhecido"}`,
			);
		}
	}

	async getStatus(): Promise<{
		status: string;
		sessionId?: string;
		details?: unknown;
		terminalMode?: boolean;
	}> {
		const response = await this.#transport({ type: "status" }, DEFAULT_TIMEOUT_MS);
		if (!response.ok) {
			return {
				status: "error",
				details: response.error,
				terminalMode: this.#terminalMode,
			};
		}
		return {
			status: "ready",
			sessionId: response.sessionId,
			details: response.output ?? undefined,
			terminalMode: this.#terminalMode,
		};
	}

	async binaryHint(): Promise<string | undefined> {
		if (typeof window === "undefined") return undefined;
	const raw = (window as unknown) as { binaryPath?: unknown } | undefined;
	if (raw && typeof raw === "object" && "binaryPath" in raw) {
		const path = raw.binaryPath;
		return typeof path === "string" ? path : undefined;
	}
	return undefined;
	}
}

/** Cria um adaptador Claude Code ligado a um transporte de execução injetado. */
export function createClaudeAdapter(
	options: Omit<ClaudeAdapterOptions, "transport">,
): ClaudeAdapter {
	const transport: ClaudeTransport = async () => {
		throw new Error(
			"Transporte de execução do Claude Code não disponível. Forneça um ClaudeTransport.",
		);
	};
	return new ClaudeAdapter({ ...options, transport });
}
