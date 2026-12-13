/**
 * ChatMulti — interface de multi-chat para várias sessões simultâneas.
 *
 * Permite abrir múltiplos chats em paralelo, cada um isolado com seu
 * próprio histórico, modelo e runtime. Mensagens são roteadas para a
 * sessão de origem, nunca para a aba ativa por conveniência.
 */
import { useRef, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { ModelBadge } from "./ModelBadge";

interface ChatSession {
	id: string;
	title: string;
	modelId: string;
	provider: string;
	status: "idle" | "active" | "streaming" | "error";
	messages: Array<{
		id: string;
		role: "user" | "assistant" | "system";
		content: string;
		timestamp: string;
	}>;
}

interface ChatMultiProps {
	sessions: ChatSession[];
	activeSessionId: string | null;
	onSendMessage: (sessionId: string, message: string) => void;
	onSessionSelect: (sessionId: string) => void;
	onCreateSession: () => void;
}

export function ChatMulti({
	sessions,
	activeSessionId,
	onSendMessage,
	onSessionSelect,
	onCreateSession,
}: ChatMultiProps) {
	const t = useT();
	const [newMessage, setNewMessage] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);

	const activeSession = sessions.find((s) => s.id === activeSessionId);

	const handleSend = () => {
		const message = newMessage.trim();
		if (!message || !activeSessionId) return;
		onSendMessage(activeSessionId, message);
		setNewMessage("");
		inputRef.current?.focus();
	};

	const statusLabel: Record<string, string> = {
		idle: "Ocioso",
		active: "Ativo",
		streaming: "Transmitindo",
		error: "Erro",
	};

	return (
		<div className="omsk-chat-multi border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{t("chat.title")}</h3>
				<div className="flex items-center gap-2">
					<button
						onClick={onCreateSession}
						className="text-xs font-mono text-[var(--omsk-accent)] hover:underline"
					>
						{t("chat.newSession")}
					</button>
				</div>
			</div>
			<div className="flex-1 overflow-y-auto p-3">
				<div className="flex flex-col gap-4">
					{sessions.map((session) => {
						const isActive = session.id === activeSessionId;
						const lastMessage = session.messages[session.messages.length - 1];
						return (
							<div
								key={session.id}
								onClick={() => onSessionSelect(session.id)}
								className={cx(
									"rounded-lg border p-3 cursor-pointer transition-colors",
									isActive
										? "border-[var(--omsk-accent)] bg-[var(--omsk-accent)]/10"
										: "border-[var(--omsk-border-muted)] hover:bg-[var(--omsk-sidebar-item-hover)]",
								)}
							>
								<div className="flex items-center justify-between mb-2">
									<div className="flex items-center gap-2">
										<ModelBadge
											modelId={session.modelId}
											provider={session.provider}
										/>
										<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
											{statusLabel[session.status]}
										</span>
									</div>
									<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
										{session.messages.length} mensagens
									</span>
								</div>
								<h4 className="font-medium text-[var(--omsk-text)] truncate">
									{session.title}
								</h4>
								{lastMessage && (
									<p className="text-xs text-[var(--omsk-text-secondary)] line-clamp-1 mt-1">
										{lastMessage.content.slice(0, 80)}…
									</p>
								)}
							</div>
						);
					})}
					{sessions.length === 0 && (
						<p className="text-[var(--omsk-text-secondary)] text-sm text-center py-4">
							{t("chat.noSessions")}
						</p>
					)}
				</div>
			</div>
			{activeSession && (
				<div className="border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)] p-3">
					<div className="flex flex-col gap-2 max-h-96 overflow-y-auto">
						{activeSession.messages.map((msg) => (
							<div
								key={msg.id}
								className={cx(
									"flex flex-col gap-1",
									msg.role === "user"
										? "items-end"
										: "items-start",
								)}
							>
								<div className={cx(
									"rounded-lg px-3 py-2 text-sm max-w-[80%]",
									msg.role === "user"
										? "bg-[var(--omsk-accent)] text-[var(--omsk-bg)] rounded-tr-none"
										: "bg-[var(--omsk-muted)] text-[var(--omsk-text)] rounded-tl-none",
								)}>
									{msg.content}
								</div>
								<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
									{msg.role === "user" ? t("chat.user") : t("chat.assistant")}
								</span>
							</div>
						))}
					</div>
					<div className="flex gap-2 mt-3">
						<input
							ref={inputRef}
							type="text"
							value={newMessage}
							onChange={(e) => setNewMessage(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") handleSend();
							}}
							placeholder={t("chat.messagePlaceholder")}
							className="flex-1 rounded border border-[var(--omsk-border)] px-3 py-2 text-sm text-[var(--omsk-text)] bg-[var(--omsk-bg)] focus:outline-none focus:ring-1 focus:ring-[var(--omsk-accent)]"
						/>
						<button
							onClick={handleSend}
							disabled={!newMessage.trim()}
							className="text-xs font-medium border border-[var(--omsk-border)] rounded px-4 py-2 text-[var(--omsk-text)] bg-[var(--omsk-bg)] hover:bg-[var(--omsk-sidebar-item-hover)] disabled:opacity-50 disabled:pointer-events-none"
						>
							{t("chat.send")}
						</button>
					</div>
				</div>
			)}
			{!activeSession && (
				<div className="border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)] p-3 text-center">
					<p className="text-[var(--omsk-text-secondary)] text-sm">
						{t("chat.selectSession")}
					</p>
				</div>
			)}
		</div>
	);
}
