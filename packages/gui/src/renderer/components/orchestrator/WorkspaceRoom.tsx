/**
 * WorkspaceRoom — visualização de uma sala de trabalho (multi-chat).
 *
 * Exibe os participantes da sala, o objetivo compartilhado, os artefatos
 * entregues e o status de cada runtime. Cada participante mantém seu
 * histórico interno isolado; a sala só mostra o contexto compartilhado.
 */
import { useEffect, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { type WorkspaceRoom, type Participant } from "../../shared/buddy-contracts";
import { Badge } from "../common";

interface WorkspaceRoomProps {
	room: WorkspaceRoom;
	participants: Participant[];
	onParticipantSelect?: (participantId: string) => void;
}

export function WorkspaceRoom({
	room,
	participants,
	onParticipantSelect,
}: WorkspaceRoomProps) {
	const t = useT();
	const [activeParticipant, setActiveParticipant] = useState<string | null>(null);

	const statusLabel: Record<string, string> = {
		starting: t("room.status.starting"),
		ready: t("room.status.ready"),
		working: t("room.status.working"),
		waiting_input: t("room.status.waitingInput"),
		done: t("room.status.done"),
		error: t("room.status.error"),
		stopped: t("room.status.stopped"),
	};

	return (
		<section className="omsk-room border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<div className="flex items-center gap-2">
					<div className="w-2 h-2 rounded-full bg-[var(--omsk-accent)] animate-pulse" />
					<h3 className="font-semibold text-[var(--omsk-text)] truncate">{room.title}</h3>
				</div>
				<Badge variant="ghost" size="sm">
					{statusLabel[room.status] ?? room.status}
				</Badge>
			</div>
			<div className="px-3 py-2">
				<p className="text-sm text-[var(--omsk-text-secondary)]">{room.goal}</p>
				<div className="mt-2 flex gap-1 overflow-x-auto pb-1">
					{participants.map((p) => {
						const active = activeParticipant === p.id;
						return (
							<button
								key={p.id}
								onClick={() => {
									setActiveParticipant(p.id);
									onParticipantSelect?.(p.id);
								}}
								className={cx(
									"inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-mono transition-colors",
									active
										? "border-[var(--omsk-accent)] bg-[var(--omsk-accent)]/10 text-[var(--omsk-text)]"
										: "border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)] text-[var(--omsk-text-secondary)] hover:bg-[var(--omsk-sidebar-item-hover)]",
								)}
							>
								<span className="text-[var(--omsk-accent)]">{p.adapterId}</span>
								<span className="truncate max-w-[120px]">{p.runtimeLabel}</span>
							</button>
						);
					})}
				</div>
			</div>
			<div className="flex-1 overflow-y-auto p-3">
				<div className="flex flex-col gap-3">
					{participants.map((p) => (
						<div
							key={p.id}
							className={cx(
								"rounded-lg border p-3 text-sm",
								activeParticipant === p.id
									? "border-[var(--omsk-accent)] bg-[var(--omsk-bg)]"
									: "border-transparent bg-[var(--omsk-muted)]/10",
							)}
						>
							<div className="flex items-center justify-between mb-1">
								<span className="font-mono text-xs text-[var(--omsk-dim)]">
									{p.adapterId}
								</span>
								<Badge variant="ghost" size="xs">
									{statusLabel[p.status] ?? p.status}
								</Badge>
							</div>
							<p className="text-[var(--omsk-text-secondary)] leading-relaxed">
								Participante ativo na sala. Histórico interno isolado — apenas
								artefatos compartilhados são visíveis aqui.
							</p>
						</div>
					))}
				</div>
			</div>
		</section>
	);
}
