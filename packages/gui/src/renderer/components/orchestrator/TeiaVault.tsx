/**
 * TeiaVault — janela de anotações e conhecimento (Mente em Teia).
 *
 * Exibe notas do vault com backlinks, tags e proveniência. Cada nota
 * registra sua origem (arquivo, linha, sessão, agente) e se a relação
 * é EXTRACTED ou INFERRED. Sugestões de IA aparecem aguardando revisão.
 */
import { useEffect, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { type KnowledgeNode, type KnowledgeEdge } from "../../../shared/buddy-contracts";

interface TeiaVaultProps {
	notes: KnowledgeNode[];
	edges: KnowledgeEdge[];
	onNoteSelect?: (noteId: string) => void;
	onNoteCreate?: () => void;
}

const provenanceLabel: Record<string, string> = {
	EXTRACTED: "Extraído",
	INFERRED: "Inferido",
	USER_CREATED: "Usuário",
	AI_PROPOSED: "Proposto por IA",
	IMPORTED: "Importado",
};

export function TeiaVault({
	notes,
	edges,
	onNoteSelect,
	onNoteCreate,
}: TeiaVaultProps) {
	const t = useT();
	const [search, setSearch] = useState("");

	const filtered = notes.filter(
		(n) =>
			n.title.toLowerCase().includes(search.toLowerCase()) ||
			n.content?.toLowerCase().includes(search.toLowerCase()),
	);

	const edgesBySource = edges.reduce<Record<string, KnowledgeEdge[]>>((acc, e) => {
		if (!acc[e.sourceId]) acc[e.sourceId] = [];
		acc[e.sourceId]!.push(e);
		return acc;
	}, {});

	return (
		<section className="omsk-teia-vault border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{t("teia.title")}</h3>
				<div className="flex items-center gap-2">
					<button
						onClick={onNoteCreate}
						className="text-xs font-mono text-[var(--omsk-accent)] hover:underline"
					>
						{t("teia.newNote")}
					</button>
				</div>
			</div>
			<div className="px-3 py-2">
				<input
					type="text"
					placeholder={t("teia.searchPlaceholder")}
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					className="w-full rounded border border-[var(--omsk-border)] px-2 py-1 text-sm text-[var(--omsk-text)] bg-[var(--omsk-bg)] focus:outline-none focus:ring-1 focus:ring-[var(--omsk-accent)]"
				/>
			</div>
			<div className="flex-1 overflow-y-auto p-3">
				<div className="flex flex-col gap-2">
					{filtered.map((note) => {
						const related = edgesBySource[note.id] ?? [];
						return (
							<div
								key={note.id}
								onClick={() => onNoteSelect?.(note.id)}
								className={cx(
									"rounded-lg border p-3 cursor-pointer transition-colors",
									"border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)] hover:border-[var(--omsk-accent)] hover:bg-[var(--omsk-accent)]/5",
								)}
							>
								<div className="flex items-center justify-between mb-1">
									<h4 className="font-medium text-[var(--omsk-text)] truncate">
										{note.title}
									</h4>
									<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
										{provenanceLabel[note.provenance ?? "USER_CREATED"]}
									</span>
								</div>
								<p className="text-xs text-[var(--omsk-text-secondary)] line-clamp-2">
									{note.content?.slice(0, 120) ?? ""}
								</p>
								{related.length > 0 && (
									<div className="mt-2 flex flex-wrap gap-1">
										{related.map((e) => (
											<span
												key={e.id}
												className="inline-flex items-center gap-1 rounded border border-[var(--omsk-border-muted)] px-1.5 py-0.5 text-[10px] text-[var(--omsk-text-secondary)]"
											>
												{e.type}
											</span>
										))}
									</div>
								)}
							</div>
						);
					})}
					{filtered.length === 0 && (
						<p className="text-[var(--omsk-text-secondary)] text-sm text-center py-4">
							{t("teia.noNotes")}
						</p>
					)}
				</div>
			</div>
		</section>
	);
}
