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
	type MouseEvent as ReactMouseEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";

/** Acima dessa contagem de nós/arestas o preview entra no modo de segurança. */
const DEFAULT_MAX_NODES = 200;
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
	/** Limite de nós/arestas antes do modo de segurança. */
	maxNodes?: number;
	/** Tamanho do container. */
	size?: MermaidEditorSize;
	/** Mostra controles de exportação/zoom. */
	showControls?: boolean;
	/** Label de acessibilidade. */
	ariaLabel?: string;
	/** Descrição de acessibilidade. */
	ariaDescribedby?: string;
}

/** Estima o número de elementos (nós/arestas) no fonte Mermaid. */
function estimateElements(source: string): number {
	let count = 0;
	for (const line of source.split("\n")) {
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
		canvas.toBlob(
			(blob) => {
				if (blob) resolve(blob);
				else reject(new Error("falha ao codificar PNG"));
			},
			"image/png",
		);
	};
	img.onerror = () => reject(new Error("falha ao decodificar SVG para exportação"));
	img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	return promise;
}

export function MermaidEditor({
	value,
	onChange,
	auto = true,
	maxNodes = DEFAULT_MAX_NODES,
	size = "md",
	showControls = true,
	ariaLabel,
	ariaDescribedby,
}: MermaidEditorProps) {
	const t = useT();
	const [source, setSource] = useState(value);
	const [previewSvg, setPreviewSvg] = useState<string | null>(null);
	const [error, setError] = useState<MermaidError | null>(null);
	const [rendering, setRendering] = useState(false);
	const [safeConfirmed, setSafeConfirmed] = useState(false);
	const [zoom, setZoom] = useState(1);
	const [pan, setPan] = useState({ x: 0, y: 0 });
	const [isDragging, setIsDragging] = useState(false);
	const [showErrorModal, setShowErrorModal] = useState(false);
	const [exporting, setExporting] = useState(false);

	const dragStart = useRef({ clientX: 0, clientY: 0, panX: 0, panY: 0 });
	const renderTimer = useRef<number | null>(null);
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
		const id = setTimeout(() => {
			renderTimer.current = null;
			void requestPreview();
		}, PREVIEW_DEBOUNCE_MS);
		renderTimer.current = id as unknown as number;
		return () => {
			if (renderTimer.current) clearTimeout(renderTimer.current);
			renderTimer.current = null;
		};
	}, [source, auto]);

	const requestPreview = useCallback(async () => {
		const src = source.trim();
		if (!src) {
			setPreviewSvg(null);
			setError(null);
			setSafeConfirmed(false);
			return;
		}

		setRendering(true);
		setError(null);

		try {
			const mermaid = (await import("mermaid")).default;

			const elements = estimateElements(src);
			if (elements > maxNodes && !safeConfirmed) {
				setSafeConfirmed(true);
				setPreviewSvg(null);
				setRendering(false);
				return;
			}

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

	const downloadBlob = (blob: Blob, filename: string) => {
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = filename;
		document.body.appendChild(anchor);
		(anchor as HTMLAnchorElement).click();
		document.body.removeChild(anchor);
		URL.revokeObjectURL(url);
	};

	const onExport = async () => {
		if (!previewSvg) return;
		setExporting(true);
		try {
			const blob = await svgToPngBlob(previewSvg);
			downloadBlob(blob, "diagrama-mermaid.png");
		} catch {
			// fallback: exporta o próprio SVG
			const blob = new Blob([previewSvg], { type: "image/svg+xml;charset=utf-8" });
			downloadBlob(blob, "diagrama-mermaid.svg");
		} finally {
			setExporting(false);
		}
	};

	// Pan por arrasto (clique arrastar no preview).
	const svgWrapperRef = useRef<HTMLDivElement>(null);

	const onPointerDown = (event: ReactMouseEvent) => {
		if (event.button !== 0) return;
		const wrapper = svgWrapperRef.current;
		if (!wrapper) return;
		setIsDragging(true);
		dragStart.current = {
			clientX: event.clientX,
			clientY: event.clientY,
			panX: pan.x,
			panY: pan.y,
		};
		wrapper.style.cursor = "grabbing";
	};

	const onPointerMove = (event: ReactMouseEvent) => {
		if (!isDragging) return;
		const wrapper = svgWrapperRef.current;
		if (!wrapper) return;
		const dx = event.clientX - dragStart.current.clientX;
		const dy = event.clientY - dragStart.current.clientY;
		setPan({
			x: dragStart.current.panX + dx / scale,
			y: dragStart.current.panY + dy / scale,
		});
	};

	const onPointerUp = () => {
		setIsDragging(false);
		const wrapper = svgWrapperRef.current;
		if (wrapper) wrapper.style.cursor = "";
	};

	const parseMermaidError = (cause: unknown): MermaidError => {
		if (cause instanceof Error) {
			const match = cause.message.match(/\((\d+)(?::(\d+))?\)/);
			return {
				message: cause.message,
				position: match
					? {
							line: parseInt(match[1], 10),
							column: match[2] ? parseInt(match[2], 10) : undefined,
					  }
					: undefined,
				raw: cause.message,
			};
		}
		return { message: String(cause) };
	};

	const setSafeMode = (val: boolean) => {
		setSafeConfirmed(val);
	};

	const variantClass = (variant: "primary" | "secondary" | "ghost" | "danger") =>
		variant === "primary"
			? "bg-(--omsk-accent) text-(--omsk-bg-primary) hover:brightness-110"
			: variant === "ghost"
				? "bg-transparent text-(--omsk-muted) hover:bg-(--omsk-selected-bg) hover:text-(--omsk-text)"
				: "border border-(--omsk-border-muted) bg-(--omsk-selected-bg)/30 text-(--omsk-text) hover:bg-(--omsk-selected-bg)";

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
		type?: "submit" | "reset" | "button";
	}) {
		return (
			<button
				className={`inline-flex select-none items-center justify-center border font-medium transition-colors duration-150 disabled:opacity-60 disabled:pointer-events-none rounded-xl px-3 py-1.5 text-omsk-xs ${variantClass(
					variant,
				)} ${disabled ? "opacity-50" : ""}`}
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

	return (
		<div className="omsk-mermaid-editor rounded-lg border border-(--omsk-border) bg-(--omsk-bg) overflow-hidden flex flex-col">
			{showControls && (
				<div className="flex items-center gap-2 px-3 py-2 border-b border-(--omsk-border-muted) bg-(--omsk-muted)/10">
					<EditorButton
						variant="ghost"
						size="sm"
						onClick={renderNow}
						disabled={rendering || safeConfirmed}
						title="Renderizar diagrama"
					>
						<Play size={14} />
					</EditorButton>
					<EditorButton
						variant="ghost"
						size="sm"
						onClick={onExport}
						disabled={!previewSvg}
						title="Exportar PNG/SVG"
					>
						<Plus size={14} />
					</EditorButton>
					{safeConfirmed && (
						<EditorButton
							variant="danger"
							size="sm"
							onClick={() => setSafeConfirmed(true)}
							title="Confirmar renderização de diagrama grande"
						>
							<ShieldAlert size={14} />
						</EditorButton>
					)}
					{error && (
						<EditorButton
							variant="ghost"
							size="sm"
							onClick={() => setShowErrorModal(true)}
							title="Ver detalhes do erro"
						>
							<X size={14} />
						</EditorButton>
					)}
					<EditorButton
						variant="ghost"
						size="sm"
						onClick={() => setZoom((z) => Math.min(z + 0.25, MAX_ZOOM))}
						title="Aumentar zoom"
					>
						<ZoomIn size={14} />
					</EditorButton>
					<EditorButton
						variant="ghost"
						size="sm"
						onClick={() => setZoom((z) => Math.max(z - 0.25, MIN_ZOOM))}
						title="Diminuir zoom"
					>
						<ZoomOut size={14} />
					</EditorButton>
				</div>
			)}
			<div
				ref={svgWrapperRef}
				className="relative flex-1 overflow-auto bg-(--omsk-bg)"
				style={{
					transform: `scale(${scale}) translate(${pan.x}px, ${pan.y}px)`,
					transformOrigin: "top left",
				}}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerLeave={onPointerUp}
			>
				{rendering && (
					<div className="absolute inset-0 flex items-center justify-center bg-(--omsk-bg)/80 z-10">
						<div className="flex flex-col items-center gap-2">
							<div className="rounded-full border-4 border-(--omsk-accent) border-t-transparent w-8 h-8 animate-spin" />
							<span className="text-[var(--omsk-dim)] text-xs">Renderizando…</span>
						</div>
					</div>
				)}
				{error && !previewSvg && (
					<div className="absolute inset-0 flex items-center justify-center bg-(--omsk-bg)/90 z-20 p-4">
						<div className="max-w-md bg-(--omsk-error) border border-(--omsk-error-dim) rounded-lg p-4 text-(--omsk-error-text)">
							<h3 className="font-semibold mb-2">Erro ao renderizar Mermaid</h3>
							<pre className="text-xs font-mono mb-2 overflow-x-auto">{error.message}</pre>
							{error.position && (
								<p className="text-xs text-(--omsk-dim)">
									Linha {error.position.line}{error.position.column ? `, coluna ${error.position.column}` : ""}
								</p>
							)}
							<button
								onClick={() => {
									setError(null);
									setShowErrorModal(false);
								}}
								className="mt-2 text-xs underline text-(--omsk-accent)"
							>
								Tentar novamente
							</button>
						</div>
					</div>
				)}
				{previewSvg && (
					<div
						dangerouslySetInnerHTML={{ __html: previewSvg }}
						className="w-full h-full"
					/>
				)}
				{!previewSvg && !error && !rendering && (
					<div className="absolute inset-0 flex flex-col items-center justify-center text-(--omsk-dim)">
						<p className="text-sm">Nenhum diagrama Mermaid</p>
						<p className="text-xs mt-1">
							Escreva o fonte Mermaid e clique em Renderizar.
						</p>
					</div>
				)}
			</div>
		</div>
	);
}
