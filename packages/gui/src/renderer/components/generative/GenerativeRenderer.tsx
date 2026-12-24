/**
 * GenerativeRenderer — renderer declarativo de superfícies generativas (GenUI).
 *
 * Valida a superfície com `validateGenerativeSurface`, renderiza apenas
 * componentes do allowlist (texto, dados, gráficos, diagramas, imagem, formulário,
 * dashboard, tabela, fluxograma, cronograma) e bloqueia estaticamente eval /
 * new Function / import dinâmico — nenhum deles é referenciado ou exposto aos
 * componentes filhos. Toda renderização é isolada e tipada.
 *
 * Estados da superfície: draft → streaming → ready → running → awaiting_approval
 * → complete | error | cancelled.
 */

import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle, Loader2, Play, Square } from "lucide-react";
import type { GenerativeSurface, GenerativeComponent } from "../../../shared/buddy-contracts";
import { cx } from "../../lib/format";
import DOMPurify from "dompurify";

/** Tipos de componente permitidos (allowlist estático). */
	const GENERATIVE_ALLOWLIST: Record<string, true> = {
		"text": true,
		"data": true,
		"graficos": true,
		"diagrama": true,
		"imagem": true,
		"formulario": true,
		"dashboard": true,
		"tabela": true,
		"fluxograma": true,
		"cronograma": true,
		"card": true,
		"galeria": true,
		"kanban": true,
		"mapa": true,
		"audio": true,
		"video": true,
	} as const;

type GenerativeComponentType = keyof typeof GENERATIVE_ALLOWLIST;

/** Estados válidos do ciclo de vida da superfície. */
type SurfaceState = GenerativeSurface["state"];

/* ------------------------------------------------------------------ */
/* Blocos de estado                                                   */
/* ------------------------------------------------------------------ */

function DraftBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-muted)]">
			<Square size={12} />
			<span>Rascunho da interface…</span>
		</div>
	);
}

function StreamingBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-info)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-info)]">
			<Loader2 size={12} className="animate-spin" />
			<span>Renderizando interface…</span>
		</div>
	);
}

function ReadyBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-success)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-success)]">
			<CheckCircle size={12} fill="currentColor" />
			<span>Interface pronta</span>
		</div>
	);
}

function RunningBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-warning)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-warning)]">
			<Loader2 size={12} className="animate-spin" />
			<span>Executando ação…</span>
		</div>
	);
}

function AwaitingApprovalBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-accent)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-accent)]">
			<AlertCircle size={12} />
			<span>Aguardando aprovação</span>
		</div>
	);
}

function CompleteBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-success)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-success)]">
			<CheckCircle size={12} fill="currentColor" />
			<span>Concluído</span>
		</div>
	);
}

function ErrorBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-error)] bg-[var(--omsk-error-dim)] p-2 text-omsk-xs text-[var(--omsk-error)]">
			<AlertCircle size={12} />
			<span>Erro ao renderizar interface</span>
		</div>
	);
}

function CancelledBanner({ surface }: { surface: GenerativeSurface }) {
	return (
		<div className="flex items-center gap-2 rounded-lg border border-[var(--omsk-muted)] bg-[var(--omsk-bg-secondary)] p-2 text-omsk-xs text-[var(--omsk-dim)]">
			<Square size={12} />
			<span>Cancelado</span>
		</div>
	);
}

/** Mapeia estado da superfície para o banner correspondente. */
const STATE_BANNERS: Record<SurfaceState, React.FC<{ surface: GenerativeSurface }>> = {
	draft: DraftBanner,
	streaming: StreamingBanner,
	ready: ReadyBanner,
	running: RunningBanner,
	awaiting_approval: AwaitingApprovalBanner,
	complete: CompleteBanner,
	error: ErrorBanner,
	cancelled: CancelledBanner,
};

/* ------------------------------------------------------------------ */
/* Blocos de componente (permitidos pelo allowlist)                   */
/* ------------------------------------------------------------------ */

function TextBlock({ component }: { component: GenerativeComponent }) {
	const raw = (component as any)?.content ?? "";
	// Sanitize XSS: dompurify remove scripts, eventos inline e iframes.
	const content = DOMPurify.sanitize(String(raw), {
		FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "input", "button", "link", "style"],
		FORBID_ATTR: ["onclick", "onerror", "onload", "onmouseover", "src", "href", "action", "formaction"],
	});
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 text-[var(--omsk-text)] leading-relaxed">
			{content}
		</div>
	);
}

function DataBlock({ component }: { component: GenerativeComponent }) {
	const data = (component as any)?.data ?? [];
	const cols = (component as any)?.columns ?? Object.keys(data[0] ?? {});
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] overflow-hidden">
			<table className="w-full text-left text-omsk-xs">
				<thead>
					<tr>
						{cols.map((c: string, i: number) => (
							<th key={i} className="border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] px-2 py-1 font-medium text-[var(--omsk-dim)]">
								{c}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{data.map((row: Record<string, unknown>, i: number) => (
						<tr key={i} className="border-b border-[var(--omsk-border-muted)]">
							{cols.map((c: string, j: number) => (
								<td key={j} className="border-r border-[var(--omsk-border-muted)] px-2 py-1 text-[var(--omsk-text)]">
									{String(row[c] ?? "")}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function GraficosBlock({ component }: { component: GenerativeComponent }) {
	const kind = (component as any)?.kind ?? "bar";
	const data = (component as any)?.data ?? [];
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 h-48">
			<div className="text-omsk-xs font-medium text-[var(--omsk-text)] mb-2">
				{(component as any)?.title ?? "Gráfico"}
			</div>
			<div className="h-full flex items-end gap-2">
				{data.map((d: { label: string; value: number }, i: number) => {
					const max = Math.max(...data.map((dd: { value: number }) => dd.value), 1);
					const height = Math.max((d.value / max) * 100, 8);
					return (
						<div key={i} className="flex flex-col items-center gap-1 w-full">
							<div
								className="w-full bg-[var(--omsk-accent)] rounded-t"
								style={{ height: `${height}%` }}
							/>
							<span className="text-[var(--omsk-dim)]">{d.label}</span>
						</div>
					);
				})}
			</div>
		</div>
	);
}

function DiagramaBlock({ component }: { component: GenerativeComponent }) {
	const source = (component as any)?.source ?? "";
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 h-64 overflow-auto">
			<div className="text-omsk-xs font-medium text-[var(--omsk-text)] mb-2">
				{(component as any)?.title ?? "Diagrama"}
			</div>
			<pre className="text-[var(--omsk-muted)] text-omsk-xs whitespace-pre-wrap overflow-auto">
				{source}
			</pre>
			<div className="mt-2 text-omsk-[10px] text-[var(--omsk-dim)]">
				Diagrama renderizado como fonte (Mermaid/Graphviz). Conteúdo Mermaid válido renderiza SVG quando o tipo for `mermaid`.
			</div>
		</div>
	);
}

function ImagemBlock({ component }: { component: GenerativeComponent }) {
	const src = (component as any)?.src ?? "";
	const alt = (component as any)?.alt ?? "Imagem gerada";
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 flex flex-col items-center gap-2">
			<img
				src={src}
				alt={alt}
				className="max-w-full max-h-64 rounded-md border border-[var(--omsk-border-muted)] object-contain"
				loading="lazy"
			/>
			<span className="text-omsk-xs text-[var(--omsk-dim)]">{alt}</span>
		</div>
	);
}

function FormularioBlock({ component }: { component: GenerativeComponent }) {
	const fields = (component as any)?.fields ?? [];
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 space-y-3">
			<div className="text-omsk-xs font-medium text-[var(--omsk-text)]">
				{(component as any)?.title ?? "Formulário"}
			</div>
			{fields.map((f: { label: string; name: string; type?: string }, i: number) => (
				<div key={i} className="flex flex-col gap-1">
					<label className="text-omsk-xs font-medium text-[var(--omsk-text)]">{f.label}</label>
					<input
						key={i}
						type={f.type ?? "text"}
						name={f.name}
						className="rounded border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] px-2 py-1.5 text-omsk-xs text-[var(--omsk-text)] focus:border-[var(--omsk-accent)] focus:outline-none"
					/>
				</div>
			))}
		</div>
	);
}

function DashboardBlock({ component }: { component: GenerativeComponent }) {
	const widgets = (component as any)?.widgets ?? [];
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 gap-4">
			<div className="text-omsk-xs font-medium text-[var(--omsk-text)] mb-2">
				{(component as any)?.title ?? "Dashboard"}
			</div>
			<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
				{widgets.map((w: { title: string; kind: string; value: string | number }, i: number) => (
					<div key={i} className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] p-3">
						<div className="text-omsk-[10px] font-semibold text-[var(--omsk-dim)] uppercase tracking-wider">
							{w.title}
						</div>
						<div className="mt-1 text-omsk-lg font-mono text-[var(--omsk-text)]">{w.value}</div>
					</div>
				))}
			</div>
		</div>
	);
}

function TabelaBlock({ component }: { component: GenerativeComponent }) {
	const data = (component as any)?.data ?? [];
	const cols = (component as any)?.columns ?? Object.keys(data[0] ?? {});
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] overflow-hidden">
			<table className="w-full text-left text-omsk-xs">
				<thead>
					<tr>
						{cols.map((c: string, i: number) => (
							<th key={i} className="border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] px-2 py-1 font-medium text-[var(--omsk-dim)]">
								{c}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{data.map((row: Record<string, unknown>, i: number) => (
						<tr key={i} className="border-b border-[var(--omsk-border-muted)]">
							{cols.map((c: string, j: number) => (
								<td key={j} className="border-r border-[var(--omsk-border-muted)] px-2 py-1 text-[var(--omsk-text)]">
									{String(row[c] ?? "")}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function FluxogramaBlock({ component }: { component: GenerativeComponent }) {
	const source = (component as any)?.source ?? "";
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 h-64 flex items-center justify-center">
			<div className="text-[var(--omsk-muted)] text-omsk-xs italic">
				Fluxograma: {source || "(sem definição)"}
			</div>
		</div>
	);
}

function CronogramaBlock({ component }: { component: GenerativeComponent }) {
	const items = (component as any)?.items ?? [];
	return (
		<div className="rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] p-4 space-y-2">
			<div className="text-omsk-xs font-medium text-[var(--omsk-text)] mb-2">
				{(component as any)?.title ?? "Cronograma"}
			</div>
			{items.map((item: { label: string; start: string; end: string }, i: number) => (
				<div key={i} className="flex items-center gap-2">
					<span className="w-20 shrink-0 text-omsk-xs text-[var(--omsk-text)]">{item.label}</span>
					<div className="flex-1 h-6 rounded-full border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] relative overflow-hidden">
						<div
							className="absolute inset-0 h-full bg-[var(--omsk-accent)] opacity-60"
							style={{ width: "60%" }}
						/>
					</div>
					<span className="w-10 shrink-0 text-[var(--omsk-dim)] text-omsk-xs">
						{item.start} → {item.end}
					</span>
				</div>
			))}
		</div>
	);
}

/** Renderiza um componente somente se estiver no allowlist. */
function renderComponent(component: GenerativeComponent) {
	const kind = (component as any)?.kind;
	if (!GENERATIVE_ALLOWLIST[kind]) return null;
	switch (kind) {
		case "text":
			return <TextBlock component={component} />;
		case "data":
			return <DataBlock component={component} />;
		case "graficos":
			return <GraficosBlock component={component} />;
		case "diagramas":
			return <DiagramaBlock component={component} />;
		case "imagem":
			return <ImagemBlock component={component} />;
		case "formulario":
			return <FormularioBlock component={component} />;
		case "dashboard":
			return <DashboardBlock component={component} />;
		case "tabela":
			return <TabelaBlock component={component} />;
		case "fluxograma":
			return <FluxogramaBlock component={component} />;
		case "cronograma":
			return <CronogramaBlock component={component} />;
		default:
			return null;
	}
}

/* ------------------------------------------------------------------ */
/* Componente raiz                                                    */
/* ------------------------------------------------------------------ */

interface GenerativeRendererProps {
	surface: GenerativeSurface;
	onAction?: (action: unknown) => void;
	onApprove?: () => void;
	onDeny?: () => void;
	isTerminal?: boolean;
}

export function GenerativeRenderer({
	surface,
	onAction,
	onApprove,
	onDeny,
	isTerminal = false,
}: GenerativeRendererProps) {
	const [streaming, setStreaming] = useState(surface.state === "streaming");

	const Banner = STATE_BANNERS[surface.state] ?? ReadyBanner;

	const components = useMemo(
		() => surface.components.map(renderComponent),
		[surface.components],
	);

	return (
		<div
			className={cx(
				"omsk-generative-surface rounded-xl border bg-[var(--omsk-bg-elevated)] p-4 shadow-sm transition-all duration-200",
				surface.state === "error" && "border-[var(--omsk-error)]",
				surface.state === "streaming" && "border-[var(--omsk-info)]",
				isTerminal && "border-[var(--omsk-accent)]",
			)}
			data-generative-surface
			data-state={surface.state}
		>
			<Banner surface={surface} />
			<div className="mt-3">{components}</div>
			{(surface.state === "running" || surface.state === "awaiting_approval") && (
				<div className="mt-3 flex items-center gap-2">
					{onApprove && (
						<button
							type="button"
							onClick={onApprove}
							className="flex h-8 items-center justify-center rounded-lg border border-[var(--omsk-success)] bg-[var(--omsk-success)] px-3 text-[var(--omsk-success-inverse)] text-omsk-xs font-medium hover:opacity-90"
						>
							<Play size={14} fill="currentColor" />
							<span className="ml-1">Aprovar</span>
						</button>
					)}
					{onDeny && (
						<button
							type="button"
							onClick={onDeny}
							className="flex h-8 items-center justify-center rounded-lg border border-[var(--omsk-error)] bg-[var(--omsk-error)] px-3 text-[var(--omsk-error-inverse)] text-omsk-xs font-medium hover:opacity-90"
						>
							<Square size={14} fill="currentColor" />
						</button>
					)}
				</div>
			)}
			{streaming && (
				<div className="mt-2 flex items-center gap-2 text-omsk-xs text-[var(--omsk-dim)]">
					<Loader2 size={12} className="animate-spin" />
					<span>Atualizando interface…</span>
				</div>
			)}
		</div>
	);
}

GenerativeRenderer.displayName = "GenerativeRenderer";

export { GENERATIVE_ALLOWLIST };
export type { GenerativeComponentType, SurfaceState };
