/**
 * DesktopBridge — host-agnostic contract between the renderer and the desktop
 * host (Electron today, Tauri after an accepted pilot).
 *
 * Feature components must only import from here. They never reference
 * `window.buddyshark`, `ipcRenderer`, Electron, or Tauri directly.
 *
 * A bridge implementation is injected at bootstrap. The renderer consumes the
 * contract through a small React context / store hook so a future Tauri
 * implementation can be swapped in without touching feature code.
 */

import type {
	DeepLinkPayload,
	IpcSidecarStatusPayload,
	IpcTabStatusPayload,
	IpcTerminalFramePayload,
	MenuAction,
	MenuActionPayload,
	UpdateStatus,
} from "./ipc-types";
import type { AgentSessionEvent, ModelCatalogUpdateFrame, OrchestratorEventFrame } from "./rpc-types";

/** Minimal RPC response envelope (mirrors shared/rpc-types.RpcResponse). */
export interface BridgeRpcResponse {
	success: boolean;
	data?: unknown;
	error?: string;
}

/** Minimal RPC command shape. */
export interface BridgeRpcCommand {
	type: string;
	[key: string]: unknown;
}

/** Version of this bridge contract. Bump when the surface changes. */
export const DESKTOP_BRIDGE_VERSION = "1";

export interface DesktopBridge {
	readonly version: typeof DESKTOP_BRIDGE_VERSION;

	// ── app lifecycle ────────────────────────────────────────────────────
	quit(): void;
	setUnsavedFiles(dirty: boolean): void;
	pathForFile(file: File): string;

	// ── RPC (sidecar command bus) ────────────────────────────────────────
	command(cmd: BridgeRpcCommand, timeoutMs?: number): Promise<BridgeRpcResponse>;
	commandForTab(tabId: string, cmd: BridgeRpcCommand, timeoutMs?: number): Promise<BridgeRpcResponse>;
	getState(): Promise<BridgeRpcResponse>;
	getAvailableModels(forceRefresh?: boolean): Promise<BridgeRpcResponse>;
	setModel(provider: string, modelId: string): Promise<BridgeRpcResponse>;
	login(providerId: string): Promise<BridgeRpcResponse>;
	setApiKey(providerId: string, apiKey: string): Promise<BridgeRpcResponse>;
	logout(providerId: string, credentialId: number): Promise<BridgeRpcResponse>;
	getLoginProviders(): Promise<BridgeRpcResponse>;

	// ── session / tab management ─────────────────────────────────────────
	newSession(parentSession?: string): Promise<BridgeRpcResponse>;
	switchSession(sessionPath: string, model?: unknown): Promise<BridgeRpcResponse>;
	dropSession(): Promise<BridgeRpcResponse>;
	branch(entryId: string): Promise<BridgeRpcResponse>;
	fork(): Promise<BridgeRpcResponse>;
	abort(): Promise<BridgeRpcResponse>;

	// ── events ───────────────────────────────────────────────────────────
	onMenuAction(callback: (action: MenuAction, payload?: MenuActionPayload) => void): () => void;
	onDeepLink(callback: (link: DeepLinkPayload) => void): () => void;
	onUpdaterStatus(callback: (status: UpdateStatus) => void): () => void;
	onSidecarStatus(callback: (status: IpcSidecarStatusPayload) => void): () => void;
	onTabStatus(callback: (payload: IpcTabStatusPayload) => void): () => void;
	onBatch(callback: (events: AgentSessionEvent[]) => void): () => void;
	onTerminalFrame(callback: (payload: IpcTerminalFramePayload) => void): () => void;
	onOrchestratorEvent(callback: (frame: OrchestratorEventFrame) => void): () => void;
	onSharkEvent(callback: (frame: SharkEventFrame) => void): () => void;
	onModelCatalogUpdate(callback: (frame: ModelCatalogUpdateFrame) => void): () => void;

	// ── orchestrator ─────────────────────────────────────────────────────
	orchestrator: {
		getState(runId?: string): Promise<BridgeRpcResponse>;
		plan(input: unknown): Promise<BridgeRpcResponse>;
		start(runId: string): Promise<BridgeRpcResponse>;
		approvePlan(runId: string, notes?: string): Promise<BridgeRpcResponse>;
		rejectPlan(runId: string, reason: string): Promise<BridgeRpcResponse>;
		steerWorker(runId: string, workerId: string, message: string): Promise<BridgeRpcResponse>;
		pause(runId: string): Promise<BridgeRpcResponse>;
		resume(runId: string): Promise<BridgeRpcResponse>;
		abort(runId: string, reason?: string): Promise<BridgeRpcResponse>;
		verifyWave(runId: string, waveIndex: number): Promise<BridgeRpcResponse>;
		rollbackWave(runId: string, waveIndex: number): Promise<BridgeRpcResponse>;
		onEvent(callback: (frame: OrchestratorEventFrame) => void): () => void;
	};

	// ── updater ──────────────────────────────────────────────────────────
	updater: {
		check(): Promise<UpdateStatus>;
		download(): Promise<UpdateStatus>;
		apply(): Promise<void>;
		getStatus(): Promise<UpdateStatus>;
		version(): Promise<string>;
	};

	// ── windows / chrome ─────────────────────────────────────────────────
	showAppMenu(anchor: { x: number; y: number }): void;
	report(error: unknown): void;
}

export interface SharkEventFrame {
	type: string;
	[key: string]: unknown;
}

/** Sink injected into the renderer at bootstrap. */
export type DesktopBridgeSink = DesktopBridge;

/** No-op bridge used in tests / non-desktop contexts. */
export function createNullBridge(): DesktopBridge {
	return {
		version: DESKTOP_BRIDGE_VERSION,
		quit: () => {},
		setUnsavedFiles: () => {},
		pathForFile: () => "",
		command: async () => ({ success: false, error: "bridge not connected" }),
		commandForTab: async () => ({ success: false, error: "bridge not connected" }),
		getState: async () => ({ success: false, error: "bridge not connected" }),
		getAvailableModels: async () => ({ success: false, error: "bridge not connected" }),
		setModel: async () => ({ success: false, error: "bridge not connected" }),
		login: async () => ({ success: false, error: "bridge not connected" }),
		setApiKey: async () => ({ success: false, error: "bridge not connected" }),
		logout: async () => ({ success: false, error: "bridge not connected" }),
		getLoginProviders: async () => ({ success: false, error: "bridge not connected" }),
		newSession: async () => ({ success: false, error: "bridge not connected" }),
		switchSession: async () => ({ success: false, error: "bridge not connected" }),
		dropSession: async () => ({ success: false, error: "bridge not connected" }),
		branch: async () => ({ success: false, error: "bridge not connected" }),
		fork: async () => ({ success: false, error: "bridge not connected" }),
		abort: async () => ({ success: false, error: "bridge not connected" }),
		onMenuAction: () => () => {},
		onDeepLink: () => () => {},
		onUpdaterStatus: () => () => {},
		onSidecarStatus: () => () => {},
		onTabStatus: () => () => {},
		onBatch: () => () => {},
		onTerminalFrame: () => () => {},
		onOrchestratorEvent: () => () => {},
		onSharkEvent: () => () => {},
		onModelCatalogUpdate: () => () => {},
		orchestrator: {
			getState: async () => ({ success: false, error: "bridge not connected" }),
			plan: async () => ({ success: false, error: "bridge not connected" }),
			start: async () => ({ success: false, error: "bridge not connected" }),
			approvePlan: async () => ({ success: false, error: "bridge not connected" }),
			rejectPlan: async () => ({ success: false, error: "bridge not connected" }),
			steerWorker: async () => ({ success: false, error: "bridge not connected" }),
			pause: async () => ({ success: false, error: "bridge not connected" }),
			resume: async () => ({ success: false, error: "bridge not connected" }),
			abort: async () => ({ success: false, error: "bridge not connected" }),
			verifyWave: async () => ({ success: false, error: "bridge not connected" }),
			rollbackWave: async () => ({ success: false, error: "bridge not connected" }),
			onEvent: () => () => {},
		},
		updater: {
			check: async () => ({ state: "idle" }),
			download: async () => ({ state: "idle" }),
			apply: async () => {},
			getStatus: async () => ({ state: "idle" }),
			version: async () => "",
		},
		showAppMenu: () => {},
		report: () => {},
	};
}
