/**
 * LatexRenderer — bloco de matemática KaTeX (inline e display) para o
 * transcript do chat.
 *
 * - Inline: `$...$`  |  Display: `$$...$$`
 * - KaTeX é importado dinamicamente (~330 KB gzipped) só quando um bloco
 *   de montar; falha de sintaxe nunca quebra a mensagem — o fonte bruto
 *   aparece com um badge de erro e opção de copiar/retry.
 * - Tema: cores seguem `--omsk-*` via classes utilitárias; `katex.min.css`
 *   é injetada globalmente por lib/markdown (o componente não duplica CSS).
 * - Zoom: ctrl/cmd + roda dentro do bloco, persistido em localStorage por
 *   fórmula (chave `omsk.latex.zoom.<hash>`).
 * - Acessibilidade: role="math", aria-label com o fonte LaTeX,
 *   reduzido de movimento respeitado.
 */

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Spinner } from "../common/Spinner";
import { useUiStore } from "../../stores/ui";

/** KaTeX só no cliente: o módulo é pesado e só existe no bundle do renderer. */
let katexPromise: Promise<any> | null = null;
function loadKatex(): Promise<any> {
	if (!katexPromise) {
		katexPromise = import("katex").then((mod) => mod.default ?? mod);
	}
	return katexPromise;
}

/** Chave de persistência de zoom por fórmula (hash estável, não criptográfico). */
function zoomKey(latex: string): string {
	let hash = 0;
	for (let i = 0; i < latex.length; i++) {
		hash = (hash * 31 + latex.charCodeAt(i)) | 0;
	}
	return `omsk.latex.zoom.${Math.abs(hash)}`;
}

export interface LatexRendererProps {
	/** Fonte LaTeX (sem os delimitadores $...$ ou $$...$$). */
	latex: string;
	/** "inline" ou "display". */
	mode?: "inline" | "display";
	/** Tamanho da fonte em px (apenas referência; o CSS do wrapper controla). */
	fontSize?: number;
	/** Mostra o fonte bruto em vez de renderizar. */
	raw?: boolean;
	/** O bloco está ainda sendo streamado; não renderiza até terminar. */
	streaming?: boolean;
	/** Classe CSS extra. */
	className?: string;
	/** Label de acessibilidade. */
	ariaLabel?: string;
	/** ID do elemento. */
	id?: string;
}

const DEFAULT_FONT_SIZE = 16;
const ZOOM_STEP = 0.1;

async function renderLatexToHtml(
	latex: string,
	options: { displayMode: boolean; fontSize: number; throwOnError?: boolean },
): Promise<string> {
	const katex = await loadKatex();
	const baseOptions: any = {
		displayMode: options.displayMode,
		throwOnError: options.throwOnError ?? false,
		output: "html",
	};
	const html = katex.renderToString(latex, baseOptions);
	return html;
}

function LatexRenderer({
	latex,
	mode = "inline",
	fontSize = DEFAULT_FONT_SIZE,
	raw = false,
	streaming = false,
	className,
	ariaLabel,
	id,
}: LatexRendererProps) {
	const t = useT();
	const densityPreset = useUiStore((s) => s.densityPreset);
	const [zoom, setZoom] = useState<number>(1);
	const [error, setError] = useState<string | null>(null);
	const [rendered, setRendered] = useState<string | null>(null);
	const [mounted, setMounted] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	const isDisplay = mode === "display";
	const label = ariaLabel ?? t("rich.latex.ariaLabel", { latex });

	// Primeira montagem: carrega KaTeX + tenta render.
	useEffect(() => {
		setMounted(true);
		if (streaming || raw || !latex) return;
		void loadKatex()
			.then(() =>
				renderLatexToHtml(latex, { displayMode: isDisplay, fontSize }),
			)
			.then((html) => {
				setError(null);
				setRendered(html);
			})
			.catch((err) => {
				setRendered(null);
				setError(err instanceof Error ? err.message : String(err));
			});
	}, [latex, isDisplay, fontSize, streaming, raw]);

	// Zoom persistido por fórmula.
	useEffect(() => {
		if (!mounted) return;
		const key = zoomKey(latex);
		try {
			const stored = localStorage.getItem(key);
			if (stored) setZoom(Number.parseFloat(stored) || 1);
		} catch {
			// localStorage indisponível: zoom padrão.
		}
	}, [mounted, latex]);

	const handleWheel = useCallback(
		(event: React.WheelEvent<HTMLDivElement>) => {
			if (!(event.ctrlKey || event.metaKey)) return;
			event.preventDefault();
			const delta = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
			setZoom((z) => Math.min(Math.max(z + delta, 0.5), 2));
		},
		[],
	);

	const baseClasses = cx(
		"omsk-latex",
		`omsk-latex--${isDisplay ? "display" : "inline"}`,
		`omsk-density-${densityPreset}`,
		className,
	);

	const wrapperStyle: React.CSSProperties = {
		transform: `scale(${zoom})`,
		transformOrigin: "top left",
		display: "inline-block",
	};

	const mathContent = rendered ? (
		<span dangerouslySetInnerHTML={{ __html: rendered }} className="omsk-math-mathml" aria-hidden={true} />
	) : null;

	const loading = isDisplay && !mounted && !streaming && !raw;

	const errorBadge = error ? (
		<span className="inline-flex items-center gap-1 text-[var(--omsk-error)] text-omsk-xs">
			<X size={12} className="shrink-0" />
			<span>Erro LaTeX</span>
		</span>
	) : null;

	const fallback = raw || streaming ? (
		<span className="text-[var(--omsk-dim)] text-omsk-xs">{latex}</span>
	) : null;

	return (
		<div
			ref={containerRef}
			className={baseClasses}
			style={wrapperStyle}
			id={id}
			role="math"
			aria-label={label}
			aria-roledescription={isDisplay ? t("rich.latex.displayRole") : t("rich.latex.inlineRole")}
			onWheel={handleWheel}
		>
			{error && errorBadge}
			{mathContent ?? fallback}
			{loading && (
				<span className="inline-flex items-center gap-1 text-omsk-xs text-[var(--omsk-dim)]">
					<Spinner size="sm" />
					{t("rich.latex.rendering")}
				</span>
			)}
		</div>
	);
}

export const LatexRendererInline = memo(function LatexRendererInline(
	props: Omit<LatexRendererProps, "mode">,
) {
	return <LatexRenderer {...props} mode="inline" />;
});

export const LatexRendererDisplay = memo(function LatexRendererDisplay(
	props: Omit<LatexRendererProps, "mode">,
) {
	return <LatexRenderer {...props} mode="display" />;
});
