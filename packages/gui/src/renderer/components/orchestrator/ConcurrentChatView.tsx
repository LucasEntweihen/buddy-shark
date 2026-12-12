/**
 * ConcurrentChatView (Phase 3 — Orca-style concurrent control).
 *
 * Renders N chat sessions simultaneously in a responsive grid (2 columns
 * default). Each cell renders that tab's `ChatStream` under its own session
 * runtime (read-only transcript; the parent panel owns switching/close), a
 * status indicator, and a tab chip with name + model badge.
 *
 * Keyboard shortcuts `⌘/Ctrl 1`…`N` focus the matching cell (via `onFocusTab`).
 * "Compare" mode highlights differences in thinking/tool calls across sessions
 * by tagging cells whose model differs from the active cell.
 */

import { AlertCircle, ChevronDown, Maximize2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ModelInfo } from "../../../shared/rpc-types";
import type { IpcTabGroup } from "../../../shared/ipc-types";
import type { BadgeVariant } from "../common";
import { createTabRpc } from "../../lib/tab-rpc";
import { sessionRuntime, sessionRuntimeStore, SessionRuntimeProvider } from "../../stores/session-runtime-context";
import { ensureTabRuntime } from "../../stores/tab-runtime";
import { useTabsStore } from "../../stores/tabs";
import { toast } from "../../stores/toast";
import { Badge, Button } from "../common";
import { ChatStream } from "../chat/ChatStream";

interface Props {
	tabIds: string[];
	activeTabId?: string;
	onFocusTab: (id: string) => Promise<void>;
}

type BadgeVariantType = BadgeVariant;

type ChatRow = {
	tab: { id: string; title?: string; sessionName?: string | null; customTitle?: string; status: string };
	model: ModelInfo | null;
	isStreaming: boolean;
	statusLabel: string;
	variant: BadgeVariantType;
};

const STATUS_LABEL: Record<string, string> = {
	starting: "Starting",
	restarting: "Restarting",
	ready: "Ready",
	running: "Streaming",
	stopping: "Stopping",
	stopped: "Stopped",
	failed: "Failed",
};

const STATUS_VARIANT: Record<string, BadgeVariantType> = {
	starting: "warning",
	restarting: "warning",
	ready: "success",
	running: "success",
	stopping: "muted",
	stopped: "muted",
	failed: "error",
};

function tabTitle(tab: { title?: string; sessionName?: string | null; customTitle?: string }): string {
	return tab.customTitle ?? tab.title ?? tab.sessionName ?? "Untitled";
}

export function ConcurrentChatView({ tabIds, activeTabId, onFocusTab }: Props) {
	const tabs = useTabsStore(s => s.tabs);
	const compareMode = useTabsStore(s => s.groups.length > 0);
	const [focusedCell, setFocusedCell] = useState<number | null>(null);

	const rows = useMemo<ChatRow[]>(
		() =>
			tabIds
				.map(tabId => {
					const tab = tabs.find(t => t.id === tabId);
					if (!tab) return null;
					const modelStore = sessionRuntimeStore(tabId, "model");
					const sessionStore = sessionRuntimeStore(tabId, "session");
					const modelState = modelStore?.getState() as { model: ModelInfo | null; availableModels: ModelInfo[] } | undefined;
					const sessionState = sessionStore?.getState() as { isStreaming: boolean } | undefined;
					const model = modelState?.model ?? null;
					const isStreaming = sessionState?.isStreaming ?? false;
					return {
						tab,
						model,
						isStreaming,
						statusLabel: STATUS_LABEL[tab.status] ?? tab.status,
						variant: STATUS_VARIANT[tab.status] ?? "muted",
					} as ChatRow;
				})
				.filter((row): row is ChatRow => row !== null),
		[tabIds, tabs],
	);

	// Global number shortcuts: ⌘/Ctrl + 1..N focus cell N.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (!(event.ctrlKey || event.metaKey)) return;
			const key = Number(event.key);
			if (!Number.isInteger(key) || key < 1 || key > rows.length) return;
			event.preventDefault();
			void onFocusTab(rows[key - 1].tab.id);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [rows.length, onFocusTab]);

	const activeModelId = rows.find(r => r.tab.id === activeTabId)?.model?.id ?? null;

	const handleFocus = useCallback(
		async (index: number) => {
			setFocusedCell(index);
			await onFocusTab(rows[index - 1].tab.id);
		},
		[onFocusTab, rows],
	);

	const handleModelChange = useCallback(
		async (tabId: string, provider: string, modelId: string) => {
			const runtime = sessionRuntime(tabId);
			const command = runtime?.command;
			if (!command) return;
			const tabRpc = createTabRpc(command);
			const response = await tabRpc.setModel(provider, modelId);
			if (!response.success) {
				toast({ variant: "error", title: "Model switch failed", message: response.error ?? "Unknown error" });
			}
		},
		[],
	);

	const handleToggleCompare = useCallback(() => {
		if (tabs.length < 2) {
			toast({ variant: "info", message: "Open a second tab to compare." });
			return;
		}
		void (compareMode ? clearCompare() : setCompare());
	}, [compareMode, tabs.length]);

	async function setCompare() {
		const [first, second] = tabIds;
		if (!first || !second) return;
		const groups: IpcTabGroup[] = [{ axis: "columns", firstTabId: first, secondTabId: second, ratio: 0.5 }];
		try {
			await window.omsk.tabs.setView(first, [first, second], groups);
		} catch (error) {
			toast({ variant: "error", title: "Compare failed", message: String(error) });
		}
	}

	async function clearCompare() {
		try {
			await window.omsk.tabs.setView(tabIds[0] ?? "", tabIds, []);
		} catch (error) {
			toast({ variant: "error", title: "Exit compare failed", message: String(error) });
		}
	}

	if (rows.length === 0) {
		return (
			<div className="flex min-h-0 flex-col items-center justify-center gap-3 text-[var(--omsk-muted)] p-6">
				<AlertCircle size={28} className="text-[var(--omsk-dim)]" />
				<p>No sessions to compare.</p>
			</div>
		);
	}

	return (
		<div className="flex flex-col h-full min-h-0 gap-2 overflow-hidden">
			<header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--omsk-border)] bg-[var(--omsk-panel-bg)] px-4 py-3 z-10">
				<div className="flex items-center gap-2">
					<Maximize2 size={15} className="text-[var(--omsk-accent)]" />
					<span className="font-semibold text-[var(--omsk-text)]">Concurrent view ({rows.length})</span>
				</div>
				<div className="flex items-center gap-2">
					<Button size="sm" variant={compareMode ? "secondary" : "ghost"} onClick={handleToggleCompare}>
						{compareMode ? "Exit compare" : "Compare mode"}
					</Button>
					<span className="text-omsk-xs text-[var(--omsk-text-secondary)]">
						⌘1…⌘{rows.length} focus cell
					</span>
				</div>
			</header>
			<div className="flex-1 min-h-0 overflow-auto p-2">
				<div
					className={`grid gap-2 min-h-0 grid-cols-1 md:grid-cols-2`}
					style={{ gridTemplateColumns: `repeat(${Math.min(rows.length, 2)}, minmax(0, 1fr))` }}
				>
					{rows.map((row, index) => (
						<ChatCell
							key={row.tab.id}
							index={index + 1}
							row={row}
							isActive={row.tab.id === activeTabId}
							isFocused={focusedCell === index}
							onFocus={async () => { await handleFocus(index); }}
							onModelChange={(provider, modelId) => void handleModelChange(row.tab.id, provider, modelId)}
							compare={compareMode && activeModelId !== null && row.model?.id !== activeModelId}
						/>
					))}
				</div>
			</div>
		</div>
	);
}

interface ChatCellProps {
	index: number;
	row: ChatRow;
	isActive: boolean;
	isFocused: boolean;
	onFocus: () => Promise<void>;
	onModelChange: (provider: string, modelId: string) => void;
	compare: boolean;
}

function ChatCell(props: ChatCellProps) {
	const { index, row, isActive, isFocused, onFocus, onModelChange, compare } = props;
	const tab: any = row.tab;
	const model: any = row.model;
	const isStreaming = row.isStreaming;
	const statusLabel = row.statusLabel;
	const variant: any = row.variant;
	const [open, setOpen] = useState(false);
	const currentLabel = model ? (model.name ?? model.id) : "\u2014";

	const statusColor = variant === "success" ? "var(--omsk-success)" : variant === "error" ? "var(--omsk-error)" : "var(--omsk-muted)";

	const availableModels = useMemo<any[]>(
		() => {
			const modelStore = sessionRuntimeStore<{ model: ModelInfo | null; availableModels: ModelInfo[] }>(tab.id, "model");
			return modelStore?.getState().availableModels ?? [];
		},
		[tab.id],
	);

	return (
		<section
			key={tab.id}
			className={`flex min-h-0 flex-col rounded-xl border px-3 py-3 overflow-hidden ${isFocused ? "ring-2 ring-[var(--omsk-accent)] border-[var(--omsk-accent)]" : "border-[var(--omsk-border)]"} bg-[var(--omsk-input-bg)]`}
			onClick={onFocus}
		>
			<div className="flex shrink-0 items-center justify-between gap-1.5">
				<div className="flex items-center gap-2">
					<span
						aria-hidden
						className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${isStreaming ? "animate-pulse" : ""}`}
						style={{ background: statusColor }}
					/>
					<span className="truncate text-omsk-xs font-medium text-[var(--omsk-text)]">{tabTitle(tab)}</span>
				</div>
				<span className={`text-omsk-xs font-medium ${isActive ? "text-[var(--omsk-accent)]" : "text-[var(--omsk-text-secondary)]"}`}>
					{index}
				</span>
			</div>
			<div className="flex-1 min-h-0 overflow-hidden flex flex-col">
				<SessionRuntimeProvider runtime={ensureTabRuntime(tab.id)}>
					<ChatStream />
				</SessionRuntimeProvider>
			</div>
			<div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-input-bg)] px-2 py-1.5">
				{model && (
					<Badge variant="muted" className="text-omsk-xs">
						{currentLabel}
					</Badge>
				)}
				<div className="flex items-center gap-2">
					{model && availableModels.length > 0 ? (
						<select
							value={model.id}
							onChange={(e: any) => {
								const picked = availableModels.find(m => m.id === e.target.value);
								if (picked) {
									setOpen(false);
									void onModelChange(picked.provider, picked.id);
								}
							}}
							className="rounded-lg border border-[var(--omsk-input-border)] bg-[var(--omsk-input-bg)] px-1.5 py-0.5 text-omsk-xs text-[var(--omsk-text)] outline-none focus:border-[var(--omsk-input-focus-border)]"
						>
							<option value="">model</option>
							{availableModels.map((m: { id: string; name?: string; provider?: string }) => (
								<option key={`${(m.provider ?? m.id)}/${m.id}`} value={m.id}>
									{m.name ?? m.id}
								</option>
							))}
						</select>
					) : (
						<Button size="sm" variant="ghost" onClick={() => setOpen(o => !o)}>
							<ChevronDown size={12} rotate={open ? 0 : 90} />
						</Button>
					)}
					{compare && model && (
						<DiffChip kind={diffKind(model)} />
					)}
				</div>
			</div>
		</section>
	);
}

function diffKind(model: ModelInfo): "thinking" | "tools" | "text" {
	const id = (model.id + (model.name ?? "")).toLowerCase();
	if (/think|reason|o1|r1/.test(id)) return "thinking";
	if (/code|tool|agent/.test(id)) return "tools";
	return "text";
}

function DiffChip({ kind }: { kind: "thinking" | "tools" | "text" }) {
	const icon = kind === "thinking" ? <Sparkles size={11} /> : kind === "tools" ? <span className="size-4">T</span> : <span className="size-4">A</span>;
	const label = kind === "thinking" ? "thinking" : kind === "tools" ? "tool calls" : "text";
	return (
		<span className="flex items-center gap-1 rounded border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)] px-1.5 py-0.5 text-omsk-xs text-[var(--omsk-text-secondary)]">
			{icon}
			<span>{label}</span>
		</span>
	);
}