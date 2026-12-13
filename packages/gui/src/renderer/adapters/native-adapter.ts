/**
 * Buddy Shark — Adaptador nativo do omsk (sidecar via RPC).
 *
 * Implementa o contrato `RuntimeAdapter` (@/shared/buddy-contracts) sobre o
 * sidecar omsk (.exe no Windows, bun no desenvolvimento), acionado através do
 * transporte RPC do renderer (`window.omsk.rpc.command`). Nenhuma string de
 * marca é alterada aqui.
 */

import type { RpcCommand, RpcResponse } from "@/shared/rpc-types";
import type { RuntimeAdapter, RuntimeCapabilities } from "@/shared/buddy-contracts";

/** Transporte RPC: envia um comando e aguarda a resposta correlacionada. */
export type NativeRpcTransport = (command: RpcCommand, timeoutMs?: number) => Promise<RpcResponse>;

interface NativeAdapterOptions {
	id: string;
	displayName: string;
	version?: string;
	transport: NativeRpcTransport;
}

/** Capacidades do sidecar omsk nativo (RPC UI). */
const NATIVE_CAPABILITIES: RuntimeCapabilities = {
	acp: false,
	apiHttp: false,
	sdk: false,
	cliStructured: false,
	pty: false,
	streaming: true,
	auth: true,
	cancellation: true,
	files: true,
	modelSelection: true,
};

const DEFAULT_TIMEOUT_MS = 30_000;

interface RpcOkResponse extends RpcResponse {
	type: "response";
	success: true;
	data?: unknown;
}

interface RpcFailResponse extends RpcResponse {
	type: "response";
	success: false;
	error?: string;
}

function isOk(response: RpcResponse): response is RpcOkResponse {
	return response.type === "response" && response.success === true;
}

function errorText(response: RpcResponse): string {
	return response.type === "response" && typeof response.error === "string"
		? response.error
		: "erro desconhecido";
}

function sessionIdOf(response: RpcResponse): string | undefined {
	if (response.type !== "response") return undefined;
	const data = response.data;
	if (data && typeof data === "object" && "sessionId" in data) {
		const { sessionId } = data as { sessionId?: unknown };
		return typeof sessionId === "string" ? sessionId : undefined;
	}
	return undefined;
}

/** Resolve o caminho do sidecar omsk do renderer quando exposto pelo preload. */
function sidecarBinaryHint(): string | undefined {
	const omsk = (typeof window !== "undefined" && (window as unknown as { omsk?: unknown }).omsk)
		? (window as unknown as { omsk: { sidecarPath?: string } }).omsk
		: undefined;
	return omsk?.sidecarPath;
}

export class NativeAdapter {
	readonly #id: string;
	readonly #displayName: string;
	readonly #version: string | undefined;
	readonly #transport: NativeRpcTransport;
	#detected = false;
	#started = false;

	constructor(options: NativeAdapterOptions) {
		this.#id = options.id;
		this.#displayName = options.displayName;
		this.#version = options.version;
		this.#transport = options.transport;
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
		return "native";
	}

	get capabilities(): RuntimeCapabilities {
		return NATIVE_CAPABILITIES;
	}

	get version(): string | undefined {
		return this.#version;
	}

	get detected(): boolean {
		return this.#detected;
	}

	toContract(): RuntimeAdapter {
		return {
			id: this.#id,
			displayName: this.#displayName,
			adapterType: "native",
			capabilities: NATIVE_CAPABILITIES,
			version: this.#version,
			detected: this.#detected,
		};
	}

	// -----------------------------------------------------------------------
	// Lifecycle
	// -----------------------------------------------------------------------

	/**
	 * Detecta a presença do sidecar omsk (omsk.exe no Windows / bun sidecar
	 * em desenvolvimento) verificando se o transporte RPC responde a um
	 * comando leve de estado.
	 */
	async detect(): Promise<boolean> {
		try {
			const response = await this.#transport({ type: "get_state" }, DEFAULT_TIMEOUT_MS);
			this.#detected = isOk(response);
		} catch {
			this.#detected = false;
		}
		return this.#detected;
	}

	async start(): Promise<void> {
		// O sidecar é gerenciado pelo pool do processo principal; aqui apenas
		// confirmamos a conexão RPC e marcamos o adaptador como iniciado.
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
		const response = await this.#transport({ type: "new_session" }, DEFAULT_TIMEOUT_MS);
		if (!isOk(response)) {
			throw new Error(`Falha ao criar sessão nativa: ${errorText(response)}`);
		}
		return sessionIdOf(response) ?? response.id ?? "";
	}

	async sendMessage(message: string): Promise<void> {
		if (!this.#started) {
			throw new Error("Adaptador nativo não iniciado. Chame start() antes de enviar mensagens.");
		}
		const response = await this.#transport({ type: "prompt", message }, DEFAULT_TIMEOUT_MS);
		if (!isOk(response)) {
			throw new Error(`Falha ao enviar mensagem nativa: ${errorText(response)}`);
		}
	}

	async cancel(): Promise<void> {
		const response = await this.#transport({ type: "abort" }, DEFAULT_TIMEOUT_MS);
		if (!isOk(response)) {
			throw new Error(`Falha ao cancelar execução nativa: ${errorText(response)}`);
		}
	}

	async getStatus(): Promise<{ status: string; sessionId?: string; details?: unknown }> {
		const response = await this.#transport({ type: "get_state" }, DEFAULT_TIMEOUT_MS);
		if (!isOk(response)) {
			return { status: "error", details: errorText(response) };
		}
		return {
			status: "ready",
			sessionId: sessionIdOf(response),
			details: response.data,
		};
	}

	async binaryHint(): Promise<string | undefined> {
		return sidecarBinaryHint();
	}
}

/** Cria um adaptador nativo ligado ao transporte RPC do renderer (window.omsk.rpc). */
export function createNativeAdapter(options: Omit<NativeAdapterOptions, "transport">): NativeAdapter {
	const transport: NativeRpcTransport = (command, timeoutMs) => {
		const omsk = (typeof window !== "undefined" && (window as unknown as { omsk?: unknown }).omsk)
			? (window as unknown as { omsk: { rpc?: { command: NativeRpcTransport } } }).omsk
			: undefined;
		const rpcCommand = omsk?.rpc?.command;
		if (typeof rpcCommand !== "function") {
			throw new Error("Transporte RPC do omsk não disponível no renderer (window.omsk.rpc.command).");
		}
		return rpcCommand(command, timeoutMs);
	};
	return new NativeAdapter({ ...options, transport });
}
