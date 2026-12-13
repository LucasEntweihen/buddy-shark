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

import type Katex from "katex";
import type { KatexOptions } from "katex";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Spinner } from "../common/Spinner";
import { useUiStore } from "../../stores/ui";

/** KaTeX só no cliente: o módulo é pesado e só existe no bundle do renderer. */
let katexPromise: Promise<Katex> | null = null;
function loadKatex(): Promise<Katex> {
	if (!katexPromise) {
		katexPromise = import("katex").then(mod => mod.default ?? mod);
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
	/** "inline" (ao lado do texto) ou "display" (bloco próprio, centralizado). */
	mode?: "inline" | "display";
	/** Tamanho base em px; o zoom aplicado se soma a este. */
	fontSize?: number;
	/** Quando true, exibe o fonte bruto em vez de tentar renderizar KaTeX. */
	raw?: boolean;
	/** Se o bloco está em modo streaming (não renderiza KaTeX até finalizar). */
	streaming?: boolean;
	className?: string;
	/** Texto alternativo lido por leitores de tela quando a renderização falha. */
	ariaLabel?: string;
	id?: string;
}

const DEFAULT_FONT_SIZE = 16;
const ZOOM_STEP = 0.2;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;

/**
 * Renderiza LaTeX para HTML estático com KaTeX. Lança quando a sintaxe é
 * inválida — o chamador captura e exibe o fallback.
 */
async function renderLatexToHtml(
	latex: string,
	options: { displayMode: boolean; fontSize: number; throwOnError?: boolean },
): Promise<string> {
	const katex = await loadKatex();
	const baseOptions: KatexOptions = {
		displayMode: options.displayMode,
		throwOnError: options.throwOnError ?? false,
		output: "html",
		// Aumenta o tamanho da fonte via CSS no wrapper; KaTeX lê 1em = 1rem
		// do container. Não definimos `fontSize` aqui para não fixar px.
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
	const densityPreset = useUiStore(s => s.densityPreset);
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
			.then(() => renderLatexToHtml(latex, { displayMode: isDisplay, fontSize }))
			.then(html => {
				setError(null);
				setRendered(html);
			})
			.catch(err => {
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

	const reducedMotion =
		typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	const handleZoom = useCallback(
		(next: number) => {
			const value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
			setZoom(value);
			try {
				localStorage.setItem(zoomKey(latex), String(value));
			} catch {
				// ignore
			}
		},
		[latex],
	);

	const handleWheel = useCallback(
		(event: WheelEvent) => {
			if (!(event.ctrlKey || event.metaKey)) return;
			event.preventDefault();
			const delta = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
			handleZoom(zoom + delta);
		},
		[zoom, handleZoom],
	);

	const baseClasses = cx(
		"omsk-latex",
		`omsk-latex--${isDisplay ? "display" : "inline"}`,
		`omsk-density-${densityPreset}`,
		reducedMotion ? "omsk-reduced-motion" : undefined,
		className,
	);

	const wrapperStyle: React.CSSProperties = {
		fontSize: `${fontSize * zoom}px`,
	};

	const retry = () => {
		setError(null);
		void renderLatexToHtml(latex, { displayMode: isDisplay, fontSize, throwOnError: true })
			.then(html => {
				setRendered(html);
			})
			.catch(() => {
				// erro confirmado: mantém o fallback
			});
	};

	const errorBadge = error && (
		<button
			type="button"
			onClick={retry}
			title={t("rich.latex.retry")}
			className="omsk-pressable inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--omsk-error)] bg-[var(--omsk-error-dim)] text-[var(--omsk-error)] text-[0.65em] font-bold hover:bg-[var(--omsk-error)] hover:text-[var(--omsk-bg-primary)] transition-colors"
			aria-label={t("rich.latex.retry")}
		>
			⟳
		</button>
	);

	const fallback = (
		<code
			className="omsk-latex-source rounded border border-[var(--omsk-border-muted)] bg-[var(--omsk-code-bg)] px-2 py-1 text-[var(--omsk-text-secondary)] font-mono text-[0.9em] break-all whitespace-pre-wrap"
			tabIndex={0}
			aria-label={label}
			spellCheck={false}
		>
			{latex}
		</code>
	);

	if (streaming || raw) {
		return (
			<div
				ref={containerRef}
				className={baseClasses}
				style={wrapperStyle}
				id={id}
				role="math"
				aria-label={label}
				aria-roledescription={isDisplay ? t("rich.latex.displayRole") : t("rich.latex.inlineRole")}
				aria-hidden={true}
			>
				{latex}
			</div>
		);
	}

	const mathContent = rendered ? (
		<span dangerouslySetInnerHTML={{ __html: rendered }} className="omsk-math-mathml" aria-hidden={true} />
	) : null;

	const loading = isDisplay && !mounted && !streaming && !raw;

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

export const LatexRendererInline = memo(function LatexRendererInline(props: Omit<LatexRendererProps, "mode">) {
	return <LatexRenderer {...props} mode="inline" />;
});

export const LatexRendererDisplay = memo(function LatexRendererDisplay(props: Omit<LatexRendererProps, "mode">) {
	return <LatexRenderer {...props} mode="display" />;
});
