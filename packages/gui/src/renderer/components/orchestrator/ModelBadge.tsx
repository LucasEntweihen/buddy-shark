/**
 * ModelBadge — badge informativo de modelo com capacidade e proveniência.
 *
 * Mostra o nome do modelo, provedor, janela de contexto e nível de
 * capacidade. Nunca inventa preços, latência ou qualidade — apenas exibe
 * o que o runtime reporta.
 */
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";

interface ModelBadgeProps {
	modelId: string;
	provider?: string;
	contextWindow?: number;
	capabilities?: string[];
	size?: "sm" | "md";
}

export function ModelBadge({
	modelId,
	provider,
	contextWindow,
	capabilities,
	size = "md",
}: ModelBadgeProps) {
	const t = useT();

	return (
		<span className={cx(
			"inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-mono transition-colors",
			"border-[var(--omsk-border)] bg-[var(--omsk-bg)] text-[var(--omsk-text)]",
		)}>
			<span className="font-bold">{modelId}</span>
			{provider && (
				<span className="text-[var(--omsk-text-secondary)]">{provider}</span>
			)}
			{contextWindow && (
				<span className="text-[var(--omsk-text-secondary)]">
					{t("model.contextWindow", { cw: contextWindow })}
				</span>
			)}
			{capabilities?.length && (
				<span className="text-[var(--omsk-accent)] text-[10px]">
					{capabilities.join(", ")}
				</span>
			)}
		</span>
	);
}
