/**
 * TerminalPanel — múltiplos terminais e processos na mesma janela.
 *
 * Exibe cada terminal com seu PID, comando, cwd, status e código de saída.
 * Cada terminal é independente e associado a uma sala/agente/projeto.
 */
import { useEffect, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { type TerminalProcess } from "../../../shared/buddy-contracts";

interface TerminalPanelProps {
	processes: TerminalProcess[];
	onKill?: (processId: string) => void;
	onSendInput?: (processId: string, data: string) => void;
}

const statusLabel: Record<string, string> = {
	starting: "Iniciando",
	running: "Executando",
	waiting_input: "Aguardando entrada",
	done: "Concluído",
	error: "Erro",
	stopped: "Interrompido",
};

export function TerminalPanel({
	processes,
	onKill,
	onSendInput,
}: TerminalPanelProps) {
	const t = useT();
	const [input, setInput] = useState("");

	return (
		<section className="omsk-terminal-panel border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{t("terminal.title")}</h3>
				<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
					{processes.length} {t("terminal.processes")}
				</span>
			</div>
			<div className="flex-1 overflow-y-auto p-3">
				<div className="flex flex-col gap-2">
					{processes.map((p) => (
						<div
							key={p.id}
							className={cx(
								"rounded-lg border p-3",
								"border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)]",
							)}
						>
							<div className="flex items-center justify-between mb-1">
								<div className="flex items-center gap-2">
									<span className="w-2 h-2 rounded-full">
										{p.status === "running" ? (
											<span className="bg-[var(--omsk-success)] animate-pulse" />
										) : p.status === "done" ? (
											<span className="bg-[var(--omsk-muted)]" />
										) : (
											<span className="bg-[var(--omsk-warning)]" />
										)}
									</span>
									<span className="font-mono text-xs text-[var(--omsk-text)]">
										{p.command}
									</span>
								</div>
								<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
									{statusLabel[p.status]}
								</span>
							</div>
							<div className="flex flex-wrap gap-1 mb-2">
								<span className="text-[var(--omsk-text-secondary)] text-[10px] font-mono">
									PID: {p.pid ?? "—"}
								</span>
								<span className="text-[var(--omsk-text-secondary)] text-[10px] font-mono">
									{t("terminal.cwd", { cwd: p.cwd })}
								</span>
								{p.exitCode !== null && (
									<span className="text-[var(--omsk-text-secondary)] text-[10px] font-mono">
										{t("terminal.exitCode", { code: p.exitCode })}
									</span>
								)}
							</div>
							<div className="flex items-center gap-2">
								<input
									type="text"
									value={input}
									onChange={(e) => setInput(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter" && onSendInput) {
											onSendInput(p.id, input);
											setInput("");
										}
									}}
									placeholder={t("terminal.sendInput")}
									className="flex-1 rounded border border-[var(--omsk-border)] px-2 py-1 text-xs text-[var(--omsk-text)] bg-[var(--omsk-bg)] focus:outline-none focus:ring-1 focus:ring-[var(--omsk-accent)]"
									disabled={p.status !== "running" && p.status !== "waiting_input"}
								/>
								<button
									onClick={() => onKill?.(p.id)}
									className="text-xs border border-[var(--omsk-error)] bg-[var(--omsk-error)]/10 text-[var(--omsk-error)] hover:bg-[var(--omsk-error)]/20 rounded px-2.5 py-1"
								>
									{t("terminal.kill")}
								</button>
							</div>
						</div>
					))}
					{processes.length === 0 && (
						<p className="text-[var(--omsk-text-secondary)] text-sm text-center py-4">
							{t("terminal.noProcesses")}
						</p>
					)}
				</div>
			</div>
		</section>
	);
}
