/**
 * ModelRouterView — visualização do roteador inteligente de modelos.
 *
 * Mostra quais modelos estão disponíveis por provedor, o modelo selecionado
 * para a tarefa atual, a justificativa do roteamento e alternativas.
 * Nunca inventa preços, limites ou contexto máximo — apenas mostra o que o
 * runtime reporta.
 */
import { useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
interface ModelRoute {
	modelId: string;
	provider: string | null;
	status: "available" | "unavailable" | "rate_limited";
	selected: boolean;
	profile: string;
	justification: string;
}

interface ModelRouterViewProps {
	routes: ModelRoute[];
	onModelSelect?: (modelId: string) => void;
}

const statusColor: Record<string, string> = {
	available: "text-[var(--omsk-success)]",
	unavailable: "text-[var(--omsk-error)]",
	rate_limited: "text-[var(--omsk-warning)]",
};

export function ModelRouterView({ routes, onModelSelect }: ModelRouterViewProps) {
	const t = useT();
	const [selectedModel, setSelectedModel] = useState<string | null>(null);

	const activeRoute = routes.find((r) => r.selected);
	const alternatives = routes.filter((r) => !r.selected);

	return (
		<section className="omsk-model-router border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{t("router.title")}</h3>
				<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
					{routes.length} {t("router.models")}
				</span>
			</div>
			<div className="px-3 py-2">
				<div className="flex items-center gap-3 mb-4">
					<div className="w-8 h-8 rounded-lg bg-[var(--omsk-accent)]/20 flex items-center justify-center">
						<span className="text-[var(--omsk-accent)] font-bold">
							{activeRoute?.modelId.slice(0, 1) ?? "?"}
						</span>
					</div>
					<div>
						<p className="font-medium text-[var(--omsk-text)]">
							{activeRoute?.modelId ?? "—"}
						</p>
						<p className="text-xs text-[var(--omsk-text-secondary)]">
							{activeRoute?.provider ?? "—"}
						</p>
						{activeRoute && (
							<p className="text-xs text-[var(--omsk-text-secondary)]">
								{t("router.selectedBy", { profile: activeRoute.profile })}
							</p>
						)}
					</div>
					{activeRoute && (
						<span className={cx(
							"px-2 py-1 rounded text-[10px] font-mono",
							statusColor[activeRoute.status] ?? "text-[var(--omsk-text-secondary)]",
						)}>
							{activeRoute.status}
						</span>
					)}
				</div>
				{activeRoute?.justification && (
					<p className="text-sm text-[var(--omsk-text-secondary)] mb-4">
						{t("router.justification", { justification: activeRoute.justification })}
					</p>
				)}
				{alternatives.length > 0 && (
					<div className="overflow-y-auto max-h-48">
						<table className="w-full text-sm">
							<thead>
								<tr className="border-b border-[var(--omsk-border-muted)]">
									<th className="text-left pb-1 text-[var(--omsk-text-secondary)]">
										{t("router.model")}
									</th>
									<th className="text-left pb-1 text-[var(--omsk-text-secondary)]">
										{t("router.provider")}
									</th>
									<th className="text-right pb-1 text-[var(--omsk-text-secondary)]">
										{t("router.status")}
									</th>
								</tr>
							</thead>
							<tbody>
								{alternatives.map((route) => (
									<tr
										key={route.modelId}
										className={cx(
											"border-b border-[var(--omsk-border-muted)] transition-colors",
											route.selected
												? "bg-[var(--omsk-accent)]/10"
												: "hover:bg-[var(--omsk-sidebar-item-hover)]",
										)}
										onClick={() => {
											setSelectedModel(route.modelId);
											onModelSelect?.(route.modelId);
										}}
									>
										<td className="py-1 text-[var(--omsk-text)]">
											{route.modelId}
											{route.selected && (
												<span className="ml-1 text-xs text-[var(--omsk-accent)]">
													{t("router.selected")}
												</span>
											)}
										</td>
										<td className="py-1 text-[var(--omsk-text-secondary)] font-mono">
											{route.provider ?? "—"}
										</td>
										<td className="py-1 text-right text-[var(--omsk-text-secondary)] font-mono">
											{route.status}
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
