/**
 * Múltiplos processos/terminais por janela, indexados por sala (room).
 *
 * Valida cada entrada com `TerminalProcessSchema` (contrato buddy v1) e
 * expõe spawn/kill/listar-por-sala/enviar-input/redimensionar/exit-code.
 * O supervisor encerra todos os processos de uma sessão quando ela é
 * encerrada, evitando processos órfãos na máquina do usuário.
 */
import { create } from "zustand";
import type { RpcCommand, RpcResponse } from "../../shared/rpc-types";
import {
	TerminalProcessSchema,
	type TerminalProcess,
	validateTerminalProcess,
} from "../../shared/buddy-contracts";

interface TerminalProcessStore {
	byId: Record<string, TerminalProcess>;
	byRoom: Record<string, string[]>;
	/** tabId -> conjunto de processIds que este store supervisiona (para o supervisor de encerramento). */
	byTab: Record<string, Set<string>>;
	spawn: (
		tabId: string,
		roomId: string,
		process: Omit<TerminalProcess, "id">,
	) => Promise<string | null>;
	kill: (tabId: string, processId: string) => Promise<void>;
	listByRoom: (roomId: string) => TerminalProcess[];
	sendInput: (tabId: string, processId: string, data: string) => Promise<void>;
	resize: (tabId: string, processId: string, cols: number, rows: number) => Promise<void>;
	getExitCode: (processId: string) => number | null;
	/** Encerra todos os processos de um tab (chamar ao fechar a sessão). */
	killAll: (tabId: string) => Promise<void>;
	/** Remove o rastreamento de um tab (não mata nada; usar killAll antes). */
	forgetTab: (tabId: string) => void;
}

const command = (tabId: string, rpcCommand: RpcCommand): Promise<RpcResponse> =>
	window.omsk.rpc.commandForTab(tabId, rpcCommand);

function toTerminalProcess(
	id: string,
	roomId: string,
	input: Omit<TerminalProcess, "id">,
	rpcInfo?: { pid?: number; running?: boolean; exitCode?: number; startedAt?: number },
): TerminalProcess {
	const now = new Date().toISOString();
	const process: TerminalProcess = {
		id,
		roomId,
		participantId: input.participantId ?? null,
		pid: rpcInfo?.pid ?? null,
		ppid: input.ppid ?? null,
		command: input.command,
		args: input.args ?? [],
		cwd: input.cwd,
		env: input.env ?? {},
		pty: input.pty ?? false,
		status: rpcInfo?.running === false ? "done" : "starting",
		exitCode: rpcInfo?.exitCode ?? null,
		startedAt: rpcInfo?.startedAt ? new Date(rpcInfo.startedAt).toISOString() : now,
		finishedAt: null,
		stdoutLines: 0,
		stderrLines: 0,
		createdBy: input.createdBy,
	};
	return validateTerminalProcess(process);
}

export const useTerminalsProcessStore = create<TerminalProcessStore>()(() => ({
	byId: {},
	byRoom: {},
	byTab: {},
	spawn: async (tabId, roomId, process) => {
		const id = crypto.randomUUID();
		const response = await command(tabId, {
			type: "terminal_open",
			cols: process.pty ? 80 : undefined,
			rows: process.pty ? 24 : undefined,
			cwd: process.cwd,
		});
		if (!response.success) return null;
		const rpcInfo = response.data as
			| { terminalId: string; pid?: number; running?: boolean; exitCode?: number; startedAt?: number }
			| undefined;
		const terminalId = rpcInfo?.terminalId ?? id;
		const entry = toTerminalProcess(terminalId, roomId, process, rpcInfo);
		useTerminalsProcessStore.setState(state => {
			const byId = { ...state.byId, [terminalId]: entry };
			const byRoom = { ...state.byRoom, [roomId]: [...(state.byRoom[roomId] ?? []), terminalId] };
			const byTab = { ...state.byTab };
			byTab[tabId] = new Set([...(byTab[tabId] ?? []), terminalId]);
			return { byId, byRoom, byTab };
		});
		return terminalId;
	},
	kill: async (tabId, processId) => {
		const entry = useTerminalsProcessStore.getState().byId[processId];
		if (!entry) return;
		const response = await command(tabId, { type: "terminal_close", terminalId: processId }).catch(
			() => null,
		);
		if (!response?.success) {
			// Já foi fechado do lado do sidecar: descarta o registro local.
			useTerminalsProcessStore.setState(state => {
				const byId = { ...state.byId };
				delete byId[processId];
				const byRoom = { ...state.byRoom };
				byRoom[entry.roomId] = (byRoom[entry.roomId] ?? []).filter(id => id !== processId);
				const byTab = { ...state.byTab };
				byTab[tabId] = new Set([...(byTab[tabId] ?? [])].filter(id => id !== processId));
				return { byId, byRoom, byTab };
			});
			return;
		}
		useTerminalsProcessStore.setState(state => {
			const byId = { ...state.byId };
			const previous = byId[processId];
			byId[processId] = previous
				? { ...previous, status: "stopped", finishedAt: new Date().toISOString() }
				: previous;
			const byRoom = { ...state.byRoom };
			byRoom[entry.roomId] = (byRoom[entry.roomId] ?? []).filter(id => id !== processId);
			const byTab = { ...state.byTab };
			byTab[tabId] = new Set([...(byTab[tabId] ?? [])].filter(id => id !== processId));
			return { byId, byRoom, byTab };
		});
	},
	listByRoom: roomId => {
		const { byId, byRoom } = useTerminalsProcessStore.getState();
		return (byRoom[roomId] ?? []).map(id => byId[id]).filter(Boolean);
	},
	sendInput: async (tabId, processId, data) => {
		await command(tabId, { type: "terminal_input", terminalId: processId, data }).catch(() => {});
	},
	resize: async (tabId, processId, cols, rows) => {
		await command(tabId, { type: "terminal_resize", terminalId: processId, cols, rows }).catch(
			() => {},
		);
	},
	getExitCode: processId => {
		const entry = useTerminalsProcessStore.getState().byId[processId];
		return entry ? entry.exitCode : null;
	},
	killAll: async tabId => {
		const { byTab } = useTerminalsProcessStore.getState();
		const processIds = [...(byTab[tabId] ?? [])];
		await Promise.all(
			processIds.map(processId =>
				command(tabId, { type: "terminal_close", terminalId: processId }),
			),
		);
		useTerminalsProcessStore.setState(state => {
			const byId = { ...state.byId };
			const byRoom = { ...state.byRoom };
			for (const processId of processIds) {
				const previous = byId[processId];
				delete byId[processId];
				if (previous) {
					byRoom[previous.roomId] = (byRoom[previous.roomId] ?? []).filter(id => id !== processId);
				}
			}
			const byTab = { ...state.byTab };
			delete byTab[tabId];
			return { byId, byRoom, byTab };
		});
	},
	forgetTab: tabId => {
		useTerminalsProcessStore.setState(state => {
			const byTab = { ...state.byTab };
			delete byTab[tabId];
			return { byTab };
		});
	},
}));
