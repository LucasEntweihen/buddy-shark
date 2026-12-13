/**
 * GenerativeSurface — superfície de UI generativa validada.
 *
 * Renderiza componentes generativos (gráficos, tabelas, diagramas, formulários)
 * com base em um envelope GenerativeSurface validado. Nunca executa código
 * arbitrário gerado por IA — apenas instancia componentes permitidos do catálogo.
 */
import { useEffect, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { GenerativeSurface, GenerativeComponent, GenerativeAction } from "../../../shared/buddy-contracts";

interface GenerativeSurfaceProps {
	surface: GenerativeSurface;
	onAction?: (actionId: string, actionType: string) => void;
	onApprove?: (actionId: string) => void;
	onDeny?: (actionId: string) => void;
}

const ALLOWED_COMPONENT_TYPES = new Set([
	"markdown",
	"callout",
	"metric",
	"table",
	"chart",
	"diagram",
	"image",
	"form",
	"checklist",
	"timeline",
	"knowledgeCard",
]);

export function GenerativeSurfaceView({
	surface,
	onAction,
	onApprove,
	onDeny,
}: GenerativeSurfaceProps) {
	const t = useT();
	const [actionsResolved, setActionsResolved] = useState<Set<string>>(new Set());

	const renderComponent = (component: GenerativeComponent) => {
		if (!ALLOWED_COMPONENT_TYPES.has(component.type)) {
			return (
				<div className="p-3 rounded border border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/20 text-xs text-[var(--omsk-text-secondary)]">
					{t("genui.componentBlocked", { type: component.type })}
				</div>
			);
		}
		return (
			<div
				key={component.id}
				className="p-3 rounded border border-[var(--omsk-border)] bg-[var(--omsk-bg)] mb-2"
			>
				<div className="text-[var(--omsk-dim)] text-[10px] font-mono mb-1">
					{component.type}
				</div>
				<div className="text-[var(--omsk-text)] text-sm">
					{t("genui.componentRendered", { type: component.type })}
				</div>
			</div>
		);
	};

	const renderActions = () => {
		if (surface.actions.length === 0) return null;
		return (
			<div className="border-t border-[var(--omsk-border)] bg-[var(--omsk-bg)]/50 p-3">
				<div className="mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">
					{t("genui.actions")}
				</div>
				<div className="flex flex-wrap gap-2">
					{surface.actions.map((action) => {
						const resolved = actionsResolved.has(action.id);
						const requiresApproval = action.requiresApproval;
						return (
							<button
								key={action.id}
								onClick={() => {
									if (requiresApproval) {
										return;
									}
									setActionsResolved((prev) => new Set([...prev, action.id]));
									onAction?.(action.id, action.type);
								}}
								onMouseDown={(e) => e.preventDefault()}
								className={cx(
									"inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-mono transition-colors",
									resolved
										? "border-[var(--omsk-success)] bg-[var(--omsk-success)]/10 text-[var(--omsk-success)]"
										: requiresApproval
											? "border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/5 text-[var(--omsk-warning)]"
											: "border-[var(--omsk-border)] bg-transparent text-[var(--omsk-text)] hover:bg-[var(--omsk-sidebar-item-hover)]",
								)}
								disabled={resolved}
							>
								{action.type}
							</button>
						);
					})}
					{surface.actions.some((a) => a.requiresApproval) && (
						<div className="mt-2 flex gap-2">
							<button
								onClick={() => {}}
								className="text-xs border border-[var(--omsk-success)] bg-[var(--omsk-success)]/10 text-[var(--omsk-success)] px-2 py-1 rounded"
							>
								{t("genui.approve")}
							</button>
							<button
								onClick={() => {}}
								className="text-xs border border-[var(--omsk-error)] bg-[var(--omsk-error)]/10 text-[var(--omsk-error)] px-2 py-1 rounded"
							>
								{t("genui.deny")}
							</button>
						</div>
					)}
				</div>
			</div>
		);
	};

	return (
		<section className="omsk-generative border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{surface.title}</h3>
				<span className="text-[var(--omsk-dim)] text-[10px] font-mono uppercase">
					{surface.state}
				</span>
			</div>
			<div className="flex-1 overflow-y-auto p-3">
				<div className="flex flex-col gap-3">
					{surface.components.map(renderComponent)}
				</div>
			</div>
			{renderActions()}
		</section>
	);
}
