/**
 * ModelRouter — visualização do despachante de modelos.
 *
 * Mostra quais modelos estão disponíveis por provedor, o modelo selecionado
 * para a tarefa atual, a justificativa do roteamento e alternativas.
 * Nunca inventa preços, limites ou contexto máximo — apenas mostra o que o
 * runtime reporta.
 */
import { useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";

interface ModelRank {
	model: { id: string };
	provider: string | null;
	score: number;
	reasons: string[];
	skipReasons: string[];
	selected: boolean;
	justification: string;
}

interface RouterOutput {
	profile: string;
	criteriaOrder: string[];
	ranked: ModelRank[];
	selected: ModelRank | null;
}

interface ModelRouterProps {
	output: RouterOutput | null;
	onModelSelect?: (modelId: string) => void;
	fallbackProvider?: string | null;
	multiProvider?: boolean;
}

export function ModelRouter({ output, onModelSelect, multiProvider = false, fallbackProvider = null }: ModelRouterProps) {
	const t = useT();
	const [expanded, setExpanded] = useState(false);

	if (!output) {
		return (
			<div className="buddyshark-model-router p-3 rounded-lg border border-[var(--buddyshark-border)] bg-[var(--buddyshark-bg)]">
				<p className="text-[var(--buddyshark-text-secondary)] text-sm">
					{t("router.noSelection")}
				</p>
			</div>
		);
	}

	const selected = output.selected;

	return (
		<section className="buddyshark-model-router border border-[var(--buddyshark-border)] rounded-lg bg-[var(--buddyshark-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--buddyshark-border-muted)] bg-[var(--buddyshark-muted)]/30">
				<h3 className="font-semibold text-[var(--buddyshark-text)]">{t("router.title")}</h3>
				<button
					onClick={() => setExpanded(!expanded)}
					className="text-xs font-mono text-[var(--buddyshark-accent)] hover:underline"
				>
					{expanded ? t("router.collapse") : t("router.expand")}
				</button>
			</div>
			<div className="px-3 py-2">
				<div className="flex items-center gap-3 mb-3">
					<div className="w-8 h-8 rounded-lg bg-[var(--buddyshark-accent)]/20 flex items-center justify-center">
						<span className="text-[var(--buddyshark-accent)] font-bold">
							{selected?.model.id.slice(0, 1) ?? "?"}
						</span>
					</div>
					<div>
						<p className="font-medium text-[var(--buddyshark-text)]">
							{selected?.model.id ?? "—"}
						</p>
						<p className="text-xs text-[var(--buddyshark-text-secondary)]">
							{t("router.selectedBy", { profile: output.profile })}
						</p>
					</div>
				</div>
				{selected?.justification && (
					<p className="text-sm text-[var(--buddyshark-text-secondary)] mb-3">
						{t("router.justification", { justification: selected.justification })}
					</p>
				)}
				{expanded && output.ranked.length > 1 && (
					<div className="overflow-y-auto max-h-48">
						<table className="w-full text-sm">
							<thead>
								<tr className="border-b border-[var(--buddyshark-border-muted)]">
									<th className="text-left pb-1 text-[var(--buddyshark-text-secondary)]">
										{t("router.model")}
									</th>
									<th className="text-left pb-1 text-[var(--buddyshark-text-secondary)]">
										{t("router.provider")}
									</th>
									<th className="text-right pb-1 text-[var(--buddyshark-text-secondary)]">
										{t("router.score")}
									</th>
								</tr>
							</thead>
							<tbody>
								{output.ranked.map((r) => (
									<tr
										key={r.model.id}
										className={cx(
											"border-b border-[var(--buddyshark-border-muted)] transition-colors",
											r.selected
												? "bg-[var(--buddyshark-accent)]/10"
												: "hover:bg-[var(--buddyshark-sidebar-item-hover)]",
										)}
										onClick={() => onModelSelect?.(r.model.id)}
									>
										<td className="py-1 text-[var(--buddyshark-text)]">
											{r.model.id}
											{r.selected && r.model.id === selected?.model.id && (
												<span className="ml-1 text-xs text-[var(--buddyshark-accent)]">
													{t("router.selected")}
												</span>
											)}
										</td>
										<td className="py-1 text-[var(--buddyshark-text-secondary)] font-mono">
											{r.provider ?? "—"}
										</td>
										<td className="py-1 text-right text-[var(--buddyshark-text-secondary)] font-mono">
											{r.score}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>
		</section>
	);
}
