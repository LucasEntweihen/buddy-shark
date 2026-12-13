/**
 * MermaidEditor — editor de fonte Mermaid com preview incremental, zoom,
 * pan, exportação, mensagens de erro com linha/posição e modo de segurança
 * estrito para diagramas grandes.
 *
 * Fonte e preview são controlados externamente via `value`/`onChange`. O
 * preview renderiza via mermaid (importado preguiçosamente) e só é
 * re-renderizado enquanto `auto` estiver ligado ou o usuário acionar
 * "renderizar". Diagramas acima de `maxNodes` disparam o modo de segurança:
 * o preview fica bloqueado até o usuário confirmar.
 */

import {
	Play,
	Plus,
	ShieldAlert,
	X,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type MouseEvent as ReactMouseEvent,
	type WheelEvent as ReactWheelEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { cx } from "../../lib/format";
import { describeError } from "../../lib/errors";
import { useT } from "../../lib/i18n";

/** Acima dessa contagem de nós/arestas o preview entra no modo de segurança. */
const SAFE_NODE_LIMIT = 200;
/** Interval (ms) entre re-renders automáticos do preview enquanto se digita. */
const PREVIEW_DEBOUNCE_MS = 400;
/** Limite de zoom. */
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

/** Uma posição apontada por um erro do mermaid (linha e, opcionalmente, coluna). */
export interface MermaidErrorPosition {
	line: number;
	column?: number;
}

/** Erro de compilação/renderização de um diagrama Mermaid. */
export interface MermaidError {
	message: string;
	position?: MermaidErrorPosition;
	raw?: string;
}

/** Tamanho do container do editor. */
export type MermaidEditorSize = "sm" | "md" | "lg" | "full";

export interface MermaidEditorProps {
	/** Conteúdo fonte do diagrama Mermaid. */
	value: string;
	/** Callback chamado quando o usuário edita a fonte. */
	onChange: (value: string) => void;
	/** Renderiza automaticamente a cada alteração (desligar para diagramas grandes). */
	auto?: boolean;
	/** Limite de nós/arestas que aciona o modo de segurança. */
	maxNodes?: number;
	/** Tamanho inicial do container de preview. */
	size?: MermaidEditorSize;
	/** Se verdadeiro, exibe a barra de controles do editor. */
	showControls?: boolean;
	/** Legenda/rótulo acessível da área de edição. */
	ariaLabel?: string;
	/** ID acessível da área de edição. */
	ariaDescribedby?: string;
}

const SIZE_CLASSES: Record<MermaidEditorSize, string> = {
	sm: "h-64 min-h-[240px]",
	md: "h-96 min-h-[360px]",
	lg: "h-[600px] min-h-[480px]",
	full: "h-[700px] min-h-[560px]",
};

/** Extrai linha/coluna de mensagens de erro do mermaid quando disponíveis. */
function parseMermaidError(error: unknown): MermaidError {
	const raw = error instanceof Error ? error.message : String(error ?? "");
	let position: MermaidErrorPosition | undefined;
	let message = raw;

	// mermaid costuma reportar "Line 12: ..." ou "line 12 col 5: ...".
	const lineMatch = raw.match(/(?:line|linha)\s*(\d+)(?:\s*[:\-]\s*(?:col|coluna)\s*(\d+))?/i);
	if (lineMatch) {
		position = { line: Number.parseInt(lineMatch[1], 10), column: lineMatch[2] ? Number.parseInt(lineMatch[2], 10) : undefined };
		message = raw.replace(lineMatch[0], "").trim() || raw;
	}

	return { message, position, raw };
}

/** Conta nós e arestas aproximados a partir da fonte (heurística leve). */
function estimateElements(source: string): number {
	let count = 0;
	for (const line of source.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("%%") || trimmed.startsWith("//")) continue;
		// cada declaração com "->", "-->", "==", "--", ":" ou "{}" conta como elemento.
		if (/-->|->|==|--|:|[{}]/.test(trimmed)) count += 1;
	}
	return count;
}

/** Converte um SVG string para um Blob de PNG via canvas. */
async function svgToPngBlob(svg: string): Promise<Blob> {
	const { promise, resolve, reject } = Promise.withResolvers<Blob>();
	const img = new Image();
	img.onload = () => {
		const canvas = document.createElement("canvas");
		canvas.width = img.naturalWidth || 800;
		canvas.height = img.naturalHeight || 600;
		const ctx = canvas.getContext("2d");
		if (!ctx) return reject(new Error("sem suporte a canvas"));
		ctx.drawImage(img, 0, 0);
		canvas.toBlob(blob => resolve(blob ?? new Error("falha ao codificar PNG")), "image/png");
	};
	img.onerror = () => reject(new Error("falha ao decodificar SVG para exportação"));
	img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	return promise;
}

export function MermaidEditor({
	value,
	onChange,
	auto = true,
	maxNodes = SAFE_NODE_LIMIT,
	size = "md",
	showControls = true,
	ariaLabel,
	ariaDescribedby,
}: MermaidEditorProps) {
	const t = useT();
	const sourceRef = useRef<HTMLTextAreaElement>(null);
	const svgWrapperRef = useRef<HTMLDivElement>(null);
	const viewportRef = useRef<HTMLDivElement>(null);

	const [source, setSource] = useState(value);
	const [previewSvg, setPreviewSvg] = useState<string | null>(null);
	const [error, setError] = useState<MermaidError | null>(null);
	const [rendering, setRendering] = useState(false);
	const [safeMode, setSafeMode] = useState(false);
	const [safeConfirmed, setSafeConfirmed] = useState(false);
	const [zoom, setZoom] = useState(1);
	const [pan, setPan] = useState({ x: 0, y: 0 });
	const [isDragging, setIsDragging] = useState(false);
	const [showErrorModal, setShowErrorModal] = useState(false);
	const [exporting, setExporting] = useState(false);

	const dragStart = useRef({ clientX: 0, clientY: 0, panX: 0, panY: 0 });
	const renderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const scale = useMemo(() => Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM), [zoom]);

	// Sincroniza o valor controlado externamente.
	useEffect(() => {
		setSource(value);
	}, [value]);

	// Limpa preview quando a fonte muda (modo automático re-renderiza após debounce).
	useEffect(() => {
		if (!auto) return;
		if (renderTimer.current) clearTimeout(renderTimer.current);
		setError(null);
		setPreviewSvg(null);
		renderTimer.current = setTimeout(() => {
			renderTimer.current = null;
			void requestPreview();
		}, PREVIEW_DEBOUNCE_MS);
		return () => {
			clearTimeout(renderTimer.current);
			renderTimer.current = null;
		};
	}, [source, auto]);

	const requestPreview = useCallback(async () => {
		const src = source.trim();
		if (!src) {
			setPreviewSvg(null);
			setError(null);
			setSafeMode(false);
			return;
		}

		setRendering(true);
		setError(null);

		try {
			// eslint-disable-next-line @typescript-eslint/no-var-requires
			const mermaid = (await import("mermaid")).default;

			const elements = estimateElements(src);
			if (elements > maxNodes && !safeConfirmed) {
				setSafeMode(true);
				setPreviewSvg(null);
				setRendering(false);
				return;
			}

			setSafeMode(false);
			const { svg } = await mermaid.render(`mermaid-${Date.now()}`, src);
			setPreviewSvg(svg);
			setPan({ x: 0, y: 0 });
		} catch (cause) {
			setError(parseMermaidError(cause));
			setPreviewSvg(null);
		} finally {
			setRendering(false);
		}
	}, [source, maxNodes, safeConfirmed]);

	const renderNow = useCallback(() => {
		void requestPreview();
	}, [requestPreview]);

	const safeNodeCount = useMemo(() => estimateElements(source), [source]);

	const onExport = async () => {
		if (!previewSvg) return;
		setExporting(true);
		try {
			const blob = await svgToPngBlob(previewSvg);
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "diagrama-mermaid.png";
			document.body.append(a);
			a.click();
			document.body.remove(a);
			URL.revokeObjectURL(url);
		} catch {
			// fallback: exporta o próprio SVG
			const blob = new Blob([previewSvg], { type: "image/svg+xml;charset=utf-8" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "diagrama-mermaid.svg";
			document.body.append(a);
			a.click();
			document.body.remove(a);
			URL.revokeObjectURL(url);
		} finally {
			setExporting(false);
		}
	};

	// Pan por arrasto (clique arrastar no preview).
	const onPointerDown = (event: ReactMouseEvent) => {
		if (event.button !== 0) return;
		const wrapper = svgWrapperRef.current;
		if (!wrapper) return;
		setIsDragging(true);
		dragStart.current = { clientX: event.clientX, clientY: event.clientY, panX: pan.x, panY: pan.y };
		wrapper.style.cursor = "grabbing";
	};

	const onPointerMove = (event: ReactMouseEvent) => {
		if (!isDragging) return;
		const dx = event.clientX - dragStart.current.clientX;
		const dy = event.clientY - dragStart.current.clientY;
		setPan({ x: dragStart.current.panX + dx, y: dragStart.current.panY + dy });
	};

	const onPointerUp = () => {
		setIsDragging(false);
		svgWrapperRef.current?.style.removeProperty("cursor");
	};

	const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
		if (!(event.ctrlKey || event.metaKey)) return;
		event.preventDefault();
		const delta = event.deltaY > 0 ? -0.1 : 0.1;
		setZoom(z => Math.min(Math.max(MAX_ZOOM, MIN_ZOOM), z + delta));
	};

	const viewportStyle = {
		transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
		transformOrigin: "0 0",
	};

	// Barra de controles
	const controls = showControls ? (
		<div className="flex items-center gap-1 px-2 py-1.5 border-b border-(--omsk-border-muted) bg-(--omsk-selected-bg)/30">
			<EditorButton
				icon={<Play size={14} />}
				variant="ghost"
				onClick={renderNow}
				disabled={rendering || (safeMode && !safeConfirmed)}
				title={t("mermaidEditor.render")}
				aria-label={t("mermaidEditor.render")}
			/>
			{safeMode ? (
				<>
					<ShieldAlert size={14} className="text-(--omsk-error)" />
					<span className="text-omsk-xs text-(--omsk-muted) truncate max-w-[140px]">
						{t("mermaidEditor.safeMode", { count: safeNodeCount })}
					</span>
					<EditorButton
						icon={<Play size={14} />}
						variant="primary"
						onClick={() => { setSafeConfirmed(true); void requestPreview(); }}
						title={t("mermaidEditor.confirmSafe")}
						aria-label={t("mermaidEditor.confirmSafe")}
					/>
				</>
			) : (
				<>
					<EditorButton
						icon={<ZoomOut size={14} />}
						variant="ghost"
						onClick={() => setZoom(z => Math.max(MIN_ZOOM, z - 0.25))}
						disabled={scale <= MIN_ZOOM}
						title={t("mermaidEditor.zoomOut")}
						aria-label={t("mermaidEditor.zoomOut")}
					/>
					<span className="text-omsk-xs tabular-nums w-8 text-center">{Math.round(scale * 100)}%</span>
					<EditorButton
						icon={<ZoomIn size={14} />}
						variant="ghost"
						onClick={() => setZoom(z => Math.min(MAX_ZOOM, z + 0.25))}
						disabled={scale >= MAX_ZOOM}
						title={t("mermaidEditor.zoomIn")}
						aria-label={t("mermaidEditor.zoomIn")}
					/>
					<EditorButton
						icon={<X size={14} />}
						variant="ghost"
						onClick={onExport}
						title={t("mermaidEditor.export")}
						aria-label={t("mermaidEditor.export")}
						disabled={!previewSvg || rendering}
					/>
				</>
			)}
		</div>
	) : null;

	const errorMessage = error ? (
		<div className="p-3 rounded-lg border border-(--omsk-border-error)/50 bg-(--omsk-error)/5 text-(--omsk-error) text-omsk-sm">
			<div className="flex items-start gap-2">
				<ShieldAlert size={14} className="shrink-0 mt-0.5" />
				<div>
					<div className="font-medium">{error.message}</div>
					{error.position && (
						<div className="text-omsk-xs mt-1 truncate">
							{t("mermaidEditor.errorPosition", { line: error.position.line, column: error.position.column ?? "-" })}
						</div>
					)}
				</div>
			</div>
			{error.raw && error.raw !== error.message && (
				<button
					className="mt-2 text-omsk-xs text-(--omsk-accent) underline underline-offset-4 hover:text-(--omsk-accent-bright)"
					onClick={() => { setShowErrorModal(true); }}
					type="button"
				>
					{t("mermaidEditor.details")}
				</button>
			)}
		</div>
	) : null;

	return (
		<div className={`flex flex-col h-full border border-(--omsk-border) rounded-lg bg-(--omsk-bg-primary) shadow-sm overflow-hidden ${SIZE_CLASSES[size]}`} data-mermaid-editor>
			{controls}
			<div className="flex flex-1 min-h-0 relative overflow-hidden">
				{/* Fonte */}
				<div className="absolute inset-0 flex flex-col h-full w-full">
					<div className="flex-1 min-h-0 overflow-y-auto border-r border-(--omsk-border-muted) bg-(--omsk-bg-secondary)">
						<textarea
							ref={sourceRef}
							aria-label={ariaLabel ?? t("mermaidEditor.sourceLabel")}
							aria-describedby={ariaDescribedby}
							className="h-full w-full p-3 font-mono text-omsk-sm resize-none outline-none border-none bg-transparent text-(--omsk-text) focus-visible:ring-0"
							placeholder={t("mermaidEditor.placeholder")}
							spellCheck={false}
							value={source}
							onChange={event => setSource(event.target.value)}
							onKeyDown={event => {
								if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
									event.preventDefault();
									renderNow();
								}
							}}
						/>
					</div>
					{/* Preview (camada sobreposta) */}
					<div className="absolute inset-0 flex flex-col h-full w-full bg-(--omsk-bg-secondary)/40 backdrop-blur-sm" data-preview-layer>
						{errorMessage && <div className="absolute top-3 left-3 right-3 z-10">{errorMessage}</div>}
						<div ref={viewportRef} className="absolute inset-0 flex items-center justify-center overflow-hidden bg-(--omsk-bg-secondary)/20" onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}>
							<div ref={svgWrapperRef} className="relative select-none cursor-grab" style={viewportStyle}>
								{previewSvg ? (
									<div dangerouslySetInnerHTML={{ __html: previewSvg }} className="block shrink-0" />
								) : safeMode && !safeConfirmed ? (
									<div className="flex flex-col items-center justify-center h-full text-(--omsk-muted) text-omsk-sm">
										<ShieldAlert size={24} className="mb-2 opacity-50" />
										<div className="text-center max-w-xs">
											{t("mermaidEditor.safeBlocked", { count: safeNodeCount, limit: maxNodes })}
										</div>
									</div>
								) : (
									<div className="flex flex-col items-center justify-center h-full text-(--omsk-muted) text-omsk-sm">
										{rendering ? <span className="animate-pulse">{t("mermaidEditor.rendering")}</span> : t("mermaidEditor.emptyPreview")}
									</div>
								)}
							</div>
						</div>
					</div>
				</div>
			</div>

			{showErrorModal && error && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
					onClick={event => { if (event.target === event.currentTarget) setShowErrorModal(false); }}
					onKeyDown={event => { if (event.key === "Escape") setShowErrorModal(false); }}
					role="dialog"
					aria-modal="true"
					aria-label={t("mermaidEditor.errorTitle")}
					tabIndex={-1}
				>
					<div className="bg-(--omsk-bg-primary) border border-(--omsk-border) rounded-xl p-5 shadow-2xl w-full max-w-2xl m-4">
						<div className="flex items-center gap-2 mb-3">
							<ShieldAlert size={16} className="text-(--omsk-error)" />
							<h3 className="font-semibold text-(--omsk-text)">{t("mermaidEditor.errorTitle")}</h3>
						</div>
						<pre className="p-3 rounded-lg bg-(--omsk-bg-secondary) text-(--omsk-error) text-omsk-xs overflow-auto max-h-[300px] whitespace-pre-wrap break-words border border-(--omsk-border-muted)">{error.raw}</pre>
						<div className="mt-4 flex justify-end gap-2">
							<EditorButton variant="ghost" size="sm" onClick={() => setShowErrorModal(false)} type="button">{t("common.close")}</EditorButton>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

/** Botão inline do editor (variante primária/segundária/fantasma). */
function EditorButton({
	children,
	variant = "secondary",
	size = "sm",
	icon,
	disabled,
	title,
	ariaLabel,
	onClick,
	type = "button",
}: {
	children?: React.ReactNode;
	variant?: "primary" | "secondary" | "ghost" | "danger";
	size?: "sm" | "md" | "lg";
	icon?: React.ReactNode;
	disabled?: boolean;
	title?: string;
	ariaLabel?: string;
	onClick?: () => void;
	type?: string;
}) {
	const variantClass = variant === "primary"
		? "bg-(--omsk-accent) text-(--omsk-bg-primary) hover:brightness-110"
		: variant === "ghost"
			? "bg-transparent text-(--omsk-muted) hover:bg-(--omsk-selected-bg) hover:text-(--omsk-text)"
			: "border border-(--omsk-border-muted) bg-(--omsk-selected-bg)/30 text-(--omsk-text) hover:bg-(--omsk-selected-bg)";
	return (
		<button
			className={`inline-flex select-none items-center justify-center border font-medium transition-colors duration-150 disabled:opacity-60 disabled:pointer-events-none rounded-xl px-3 py-1.5 text-omsk-xs ${variantClass} ${disabled ? "opacity-50" : ""}`}
			disabled={disabled}
			onClick={onClick}
			title={title}
			aria-label={ariaLabel}
			type={type}
		>
			{icon && <span className="mr-1.5 shrink-0">{icon}</span>}
			{children}
		</button>
	);
}
