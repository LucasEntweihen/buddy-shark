/**
 * Teia Vault — IPC handlers exposing the SQLite TeiaVaultStore to the renderer.
 *
 * Follows the handler pattern in packages/gui/src/main/ipc.ts: each channel is
 * registered with ipcMain.handle, input is validated with the shared Zod
 * schemas (validateKnowledgeNode / validateKnowledgeEdge) when applicable, and
 * every error is caught and returned as { error: string } — never an unhandled
 * exception.
 */
import type { TeiaVaultStore } from "../renderer/stores/teia-vault";
import type { KnowledgeNode, KnowledgeEdge } from "../shared/buddy-contracts";
import { IPC_COMMANDS } from "../shared/ipc-types";
import { validateKnowledgeNode, validateKnowledgeEdge } from "../shared/buddy-contracts";

/** Shape returned on any failure, so the renderer never sees a thrown exception. */
type VaultError = { error: string };

/** Wrap a handler so any thrown error becomes { error: string }. */
function safeHandler<TArgs extends unknown[], TResult>(
	handler: (...args: TArgs) => TResult | Promise<TResult>,
): (...args: TArgs) => TResult | VaultError | Promise<TResult | VaultError> {
	return async (...args: TArgs): Promise<TResult | VaultError> => {
		try {
			return await handler(...args);
		} catch (err) {
			return { error: err instanceof Error ? err.message : String(err) };
		}
	};
}

/** Validate an id is a non-empty string. */
function requireId(id: unknown): string | VaultError {
	if (typeof id !== "string" || id.length === 0) {
		return { error: "id é obrigatório" };
	}
	return id;
}

/** Validate a KnowledgeNode payload. */
function requireNode(node: unknown): KnowledgeNode | VaultError {
	try {
		return validateKnowledgeNode(node);
	} catch (err) {
		return { error: err instanceof Error ? err.message : "KnowledgeNode inválido" };
	}
}

/** Validate a KnowledgeEdge payload. */
function requireEdge(edge: unknown): KnowledgeEdge | VaultError {
	try {
		return validateKnowledgeEdge(edge);
	} catch (err) {
		return { error: err instanceof Error ? err.message : "KnowledgeEdge inválido" };
	}
}

/** Validate a partial node patch (id is checked separately by the caller). */
function requireNodePatch(patch: unknown): Partial<KnowledgeNode> | VaultError {
	if (patch === null || typeof patch !== "object") {
		return { error: "patch deve ser um objeto" };
	}
	const asRecord = patch as Record<string, unknown>;
	if ("id" in asRecord && asRecord.id !== undefined && typeof asRecord.id !== "string") {
		return { error: "id do patch deve ser uma string" };
	}
	return asRecord as Partial<KnowledgeNode>;
}

export function registerTeiaVaultHandlers(
	deps: { store: TeiaVaultStore },
	ipcMain: Electron.IpcMain,
): void {
	const { store } = deps;

	// ---------------------------------------------------------------- nodes

	ipcMain.handle(
		IPC_COMMANDS.TEIA_LIST_NODES,
		safeHandler(() => store.listNodes()),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_GET_NODE,
		safeHandler(async (_event, id: unknown) => {
			const resolved = requireId(id);
			if (typeof resolved === "object") return resolved;
			return store.getNode(resolved);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_SAVE_NODE,
		safeHandler(async (_event, node: unknown) => {
			const validated = requireNode(node);
			if (typeof validated === "object") return validated;
			return store.saveNode(validated);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_UPDATE_NODE,
		safeHandler(async (_event, { id, patch }: { id: unknown; patch: unknown }) => {
			const resolvedId = requireId(id);
			if (typeof resolvedId === "object") return resolvedId;
			const validatedPatch = requireNodePatch(patch);
			if (typeof validatedPatch === "object") return validatedPatch;
			return store.updateNode(resolvedId, validatedPatch);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_DELETE_NODE,
		safeHandler(async (_event, id: unknown) => {
			const resolved = requireId(id);
			if (typeof resolved === "object") return resolved;
			return store.deleteNode(resolved);
		}),
	);

	// ---------------------------------------------------------------- edges

	ipcMain.handle(
		IPC_COMMANDS.TEIA_LIST_EDGES,
		safeHandler(() => store.listEdges()),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_GET_EDGE,
		safeHandler(async (_event, id: unknown) => {
			const resolved = requireId(id);
			if (typeof resolved === "object") return resolved;
			return store.getEdge(resolved);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_SAVE_EDGE,
		safeHandler(async (_event, edge: unknown) => {
			const validated = requireEdge(edge);
			if (typeof validated === "object") return validated;
			return store.saveEdge(validated);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_DELETE_EDGE,
		safeHandler(async (_event, id: unknown) => {
			const resolved = requireId(id);
			if (typeof resolved === "object") return resolved;
			return store.deleteEdge(resolved);
		}),
	);

	// ---------------------------------------------------------------- graph traversal

	ipcMain.handle(
		IPC_COMMANDS.TEIA_OUTGOING_EDGES,
		safeHandler(async (_event, nodeId: unknown) => {
			const resolved = requireId(nodeId);
			if (typeof resolved === "object") return resolved;
			return store.outgoingEdges(resolved);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_INCOMING_EDGES,
		safeHandler(async (_event, nodeId: unknown) => {
			const resolved = requireId(nodeId);
			if (typeof resolved === "object") return resolved;
			return store.incomingEdges(resolved);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_NEIGHBORS,
		safeHandler(async (_event, nodeId: unknown) => {
			const resolved = requireId(nodeId);
			if (typeof resolved === "object") return resolved;
			return store.neighbors(resolved);
		}),
	);

	// ---------------------------------------------------------------- search

	ipcMain.handle(
		IPC_COMMANDS.TEIA_SEARCH_NODES,
		safeHandler(async (_event, query: unknown) => {
			if (typeof query !== "string") {
				return { error: "query deve ser uma string" };
			}
			return store.searchNodes(query);
		}),
	);

	ipcMain.handle(
		IPC_COMMANDS.TEIA_NODES_BY_TAG,
		safeHandler(async (_event, tag: unknown) => {
			if (typeof tag !== "string" || tag.length === 0) {
				return { error: "tag deve ser uma string não vazia" };
			}
			return store.listNodesByTag(tag);
		}),
	);
}
