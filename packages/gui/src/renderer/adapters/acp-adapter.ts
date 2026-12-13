/**
 * Buddy Shark — Adaptador ACP para OpenCode e Antigravity CLI.
 *
 * Inicia um servidor ACP (Agent-to-Client Protocol) sobre stdin/stdout do
 * processo do runtime, cria/carrega sessões, envia prompts e recebe eventos
 * de streaming. Modo headless para tarefas não interativas. Não cria uma
 * segunda camada de autenticação: se o runtime já estiver logado, reusa o
 * estado de login existente.
 *
 * Implementa o contrato `RuntimeAdapter` (@/shared/buddy-contracts).
 * Nenhuma string de marca é alterada aqui.
 */

import { spawn, type ChildProcess } from "node:child_process";
import type { RuntimeAdapter, RuntimeCapabilities } from "@/shared/buddy-contracts";
import type { DetectionResult, RuntimeAdapterInstance } from "@/adapter-registry";

// ---------------------------------------------------------------------------
// Protocolo ACP (JSON-RPC 2.0 sobre stdin/stdout)
// ---------------------------------------------------------------------------

export interface AcpRequest {
	jsonrpc?: "2.0";
	id: string | number;
	method: string;
	params?: unknown;
}

export interface AcpNotification {
	jsonrpc?: "2.0";
	method: string;
	params?: unknown;
}

export interface AcpResponse {
	jsonrpc?: "2.0";
	id: string | number;
	result?: unknown;
	error?: { code: number; message: string; data?: unknown };
}

export type AcpMessage = AcpRequest | AcpNotification | AcpResponse;

export interface AcpEvent {
	type: string;
	sessionId?: string;
	timestamp: string;
	payload?: unknown;
}

export type AcpListener = (event: AcpEvent) => void;

// ---------------------------------------------------------------------------
// Capacidades
// ---------------------------------------------------------------------------

/** OpenCode e Antigravity CLI expõem ACP + streaming; sem PTY, sem SDK,
 *  sem autenticação nativa própria (login já feito no runtime). */
const ACP_CAPABILITIES: RuntimeCapabilities = {
	acp: true,
	apiHttp: false,
	sdk: false,
	cliStructured: false,
	pty: false,
	streaming: true,
	auth: false,
	cancellation: true,
	files: true,
	modelSelection: true,
};

// ---------------------------------------------------------------------------
// Opções
// ---------------------------------------------------------------------------

export interface AcpAdapterOptions {
	id: string;
	displayName: string;
	version?: string;
	command: string;
	args?: string[];
	cwd?: string;
	env?: Record<string, string>;
	headless?: boolean;
}

// ---------------------------------------------------------------------------
// Sessão ACP
// ---------------------------------------------------------------------------

interface AcpSession {
	id: string;
	createdAt: string;
}

// ---------------------------------------------------------------------------
// Adaptador
// ---------------------------------------------------------------------------

export class AcpAdapter implements RuntimeAdapterInstance {
	readonly #id: string;
	readonly #displayName: string;
	readonly #version: string | undefined;
	readonly #command: string;
	readonly #args: string[];
	readonly #cwd: string | undefined;
	readonly #env: Record<string, string>;
	readonly #headless: boolean;

	#process: ChildProcess | null = null;
	#buffer = "";
	#pending = new Map<string | number, { resolve: (value: unknown) => void; reject: (err: Error) => void }>();
	#sessions = new Map<string, AcpSession>();
	#nextRequestId = 0;
	#started = false;
	#detected = false;
	#activeSessionId: string | null = null;
	#listeners = new Map<string, Set<AcpListener>>();

	constructor(options: AcpAdapterOptions) {
		this.#id = options.id;
		this.#displayName = options.displayName;
		this.#version = options.version;
		this.#command = options.command;
		this.#args = options.args ?? [];
		this.#cwd = options.cwd;
		this.#env = options.env ?? {};
		this.#headless = options.headless ?? true;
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
		return "acp";
	}

	get capabilities(): RuntimeCapabilities {
		return ACP_CAPABILITIES;
	}

	get version(): string | undefined {
		return this.#version;
	}

	get detected(): boolean {
		return this.#detected;
	}

	get headless(): boolean {
		return this.#headless;
	}

	get activeSessionId(): string | null {
		return this.#activeSessionId;
	}

	toContract(): RuntimeAdapter {
		return {
			id: this.#id,
			displayName: this.#displayName,
			adapterType: "acp",
			capabilities: ACP_CAPABILITIES,
			version: this.#version,
			detected: this.#detected,
		};
	}

	// -----------------------------------------------------------------------
	// Eventos ACP
	// -----------------------------------------------------------------------

	on(event: string, listener: AcpListener): void {
		const set = this.#listeners.get(event) ?? new Set<AcpListener>();
		set.add(listener);
		this.#listeners.set(event, set);
	}

	off(event: string, listener: AcpListener): void {
		this.#listeners.get(event)?.delete(listener);
	}

	#emit(event: AcpEvent): void {
		this.#listeners.get(event.type)?.forEach((l) => l(event));
		this.#listeners.get("*")?.forEach((l) => l(event));
	}

	removeAllListeners(): void {
		this.#listeners.clear();
	}

	// -----------------------------------------------------------------------
	// Processo / transporte ACP
	// -----------------------------------------------------------------------

	async detect(): Promise<boolean> {
		try {
			await this.#ensureProcess();
			await this.#sendRequest("initialize", {
				protocolVersion: "2025-01-01",
				capabilities: { streaming: true },
			}, 10_000);
			this.#detected = true;
		} catch {
			this.#detected = false;
			await this.#closeProcess();
		}
		return this.#detected;
	}

	async start(): Promise<void> {
		await this.#ensureProcess();
		if (!this.#detected) {
			await this.detect();
		}
		this.#started = true;
	}

	async stop(): Promise<void> {
		this.#started = false;
		this.#detected = false;
		this.#activeSessionId = null;
		await this.#closeProcess();
	}

	async dispose(): Promise<void> {
		await this.stop();
		this.#sessions.clear();
		this.removeAllListeners();
	}

	private #ensureProcess(): Promise<void> {
		if (this.#process) return Promise.resolve();
		this.#process = spawn(this.#command, this.#args, {
			cwd: this.#cwd,
			env: { ...process.env, ...this.#env },
			stdio: ["pipe", "pipe", "pipe"],
		});

		const stdout = this.#process.stdout;
		const stderr = this.#process.stderr;
		if (stdout) stdout.on("data", (chunk) => this.#onStdout(chunk));
		if (stderr) stderr.on("data", (chunk) => this.#onStderr(chunk));

		const settle = (resolve: () => void) => {
			const cleanup = () => {
				this.#process?.removeListener("error", onError);
				this.#process?.removeListener("exit", onExit);
				resolve();
			};
			const onError = () => cleanup();
			const onExit = () => cleanup();
			this.#process?.once("error", onError);
			this.#process?.once("exit", onExit);
			this.#process?.unref?.();
			setTimeout(cleanup, 100).unref();
		};
		return new Promise<void>((resolve) => settle(resolve));
	}

	private #closeProcess(): Promise<void> {
		const { promise, resolve } = Promise.withResolvers<void>();
		if (!this.#process) {
			resolve();
			return promise;
		}
		const proc = this.#process;
		this.#process = null;
		const done = () => resolve();
		proc.once("exit", done);
		proc.once("error", done);
		try { proc.stdin?.end(); } catch { /* ignore */ }
		try { proc.kill(); } catch { /* ignore */ }
		setTimeout(done, 2_000).unref();
		return promise;
	}

	private #cleanupProcess(): void {
		this.#process = null;
		this.#detected = false;
		this.#started = false;
		this.#activeSessionId = null;
		this.#rejectAll(new Error("ACP processo encerrado"));
		this.#emit({ type: "process.exit", timestamp: new Date().toISOString() });
	}

	private #rejectAll(err: Error): void {
		for (const { reject } of this.#pending.values()) reject(err);
		this.#pending.clear();
	}

	// -----------------------------------------------------------------------
	// Leitura / roteamento de mensagens ACP
	// -----------------------------------------------------------------------

	private #onStdout(chunk: Buffer | string): void {
		this.#buffer += chunk.toString("utf8");
		let line: string;
		while ((line = this.#shiftLine()) !== null) {
			const trimmed = line.trim();
			if (!trimmed) continue;
			let message: AcpMessage;
			try {
				message = JSON.parse(trimmed);
			} catch {
				this.#emit({ type: "acp.parse_error", timestamp: new Date().toISOString(), payload: trimmed });
				continue;
			}
			this.#route(message);
		}
	}

	private #shiftLine(): string | null {
		const idx = this.#buffer.indexOf("\n");
		if (idx === -1) return null;
		const line = this.#buffer.slice(0, idx);
		this.#buffer = this.#buffer.slice(idx + 1);
		if (line.endsWith("\r")) return line.slice(0, -1);
		return line;
	}

	private #onStderr(chunk: Buffer | string): void {
		this.#emit({ type: "acp.stderr", timestamp: new Date().toISOString(), payload: chunk.toString("utf8") });
	}

	private #route(message: AcpMessage): void {
		const hasId = "id" in message && message.id !== undefined;
		const isResponse = hasId && ("result" in message || "error" in message);
		if (isResponse) {
			const response = message as AcpResponse;
			const waiter = this.#pending.get(response.id);
			if (waiter) {
				this.#pending.delete(response.id);
				if (response.error) {
					waiter.reject(new Error(`ACP ${response.id}: ${response.error.message}`));
				} else {
					waiter.resolve(response.result);
				}
			}
			return;
		}
		if ("method" in message) {
			const notification = message as AcpNotification;
			const sessionId = this.#extractSessionId(notification);
			this.#emit({
				type: notification.method,
				sessionId,
				timestamp: new Date().toISOString(),
				payload: notification.params,
			});
		}
	}

	private #extractSessionId(notification: AcpNotification): string | undefined {
		const params = notification.params;
		if (params && typeof params === "object" && "sessionId" in params) {
			const { sessionId } = params as { sessionId?: unknown };
			return typeof sessionId === "string" ? sessionId : undefined;
		}
		return undefined;
	}

	// -----------------------------------------------------------------------
	// Requisições ACP
	// -----------------------------------------------------------------------

	#sendRequest(method: string, params?: unknown, timeoutMs = 30_000): Promise<unknown> {
		const { promise, resolve, reject } = Promise.withResolvers<unknown>();
		if (!this.#process || !this.#process.stdout || !this.#process.stdin) {
			reject(new Error("ACP processo não disponível"));
			return promise;
		}
		const id = ++this.#nextRequestId;
		const message: AcpRequest = { jsonrpc: "2.0", id, method, ...(params ? { params } : {}) };
		const settle = (resolve: (value: unknown) => void, reject: (err: Error) => void) => {
			this.#pending.set(id, { resolve, reject });
		};
		settle(resolve, reject);
		let timer: NodeJS.Timeout | null = null;
		const cleanup = () => { clearTimeout(timer); this.#pending.delete(id); };
		const onTimeout = () => {
			cleanup();
			reject(new Error(`ACP timeout: ${method}`));
		};
		timer = setTimeout(onTimeout, timeoutMs).unref?.();
		try {
			this.#process.stdin.write(JSON.stringify(message) + "\n");
		} catch (err) {
			cleanup();
			reject(err instanceof Error ? err : new Error(String(err)));
		}
		return promise;
	}

	// -----------------------------------------------------------------------
	// Sessões
	// -----------------------------------------------------------------------

	async createSession(): Promise<string> {
		const result = await this.#sendRequest("session/create", { headless: this.#headless }, 15_000);
		const sessionId = this.#sessionIdFromResult(result);
		if (!sessionId) throw new Error("ACP session/create não retornou sessionId");
		const session: AcpSession = { id: sessionId, createdAt: new Date().toISOString() };
		this.#sessions.set(sessionId, session);
		this.#activeSessionId = sessionId;
		this.#emit({ type: "session.created", sessionId, timestamp: new Date().toISOString(), payload: result });
		return sessionId;
	}

	async loadSession(sessionId: string): Promise<void> {
		if (this.#sessions.has(sessionId)) {
			this.#activeSessionId = sessionId;
			return;
		}
		await this.#sendRequest("session/load", { sessionId }, 15_000);
		const session: AcpSession = { id: sessionId, createdAt: new Date().toISOString() };
		this.#sessions.set(sessionId, session);
		this.#activeSessionId = sessionId;
		this.#emit({ type: "session.loaded", sessionId, timestamp: new Date().toISOString() });
	}

	async sendMessage(message: string, sessionId?: string): Promise<void> {
		if (!this.#started) {
			throw new Error("Adaptador ACP não iniciado. Chame start() antes de enviar mensagens.");
		}
		const target = sessionId ?? this.#activeSessionId;
		if (!target) throw new Error("Nenhuma sessão ACP ativa. Crie ou carregue uma sessão primeiro.");
		await this.#sendRequest("message/send", { sessionId: target, message }, 60_000);
	}

	async cancel(): Promise<void> {
		const target = this.#activeSessionId;
		if (!target) return;
		await this.#sendRequest("message/cancel", { sessionId: target }, 10_000).catch(() => { /* best effort */ });
	}

	async getStatus(): Promise<{ status: string; sessionId?: string; details?: unknown }> {
		try {
			const result = await this.#sendRequest("session/state", { sessionId: this.#activeSessionId }, 10_000);
			return { status: "ready", sessionId: this.#activeSessionId, details: result };
		} catch {
			return { status: this.#process ? "starting" : "error", sessionId: this.#activeSessionId };
		}
	}

	// -----------------------------------------------------------------------
	// Helpers internos
	// -----------------------------------------------------------------------

	private #sessionIdFromResult(result: unknown): string | undefined {
		if (!result || typeof result !== "object") return undefined;
		const obj = result as { sessionId?: unknown; id?: unknown };
		if (typeof obj.sessionId === "string") return obj.sessionId;
		if (typeof obj.id === "string") return obj.id;
		return undefined;
	}
}

/** Cria um adaptador ACP ligado ao processo do runtime (OpenCode / Antigravity CLI). */
export function createAcpAdapter(options: AcpAdapterOptions): AcpAdapter {
	return new AcpAdapter(options);
}
