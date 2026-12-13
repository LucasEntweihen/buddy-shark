/**
 * GenerativeRenderer — renderer declarativo de superfícies generativas (GenUI).
 *
 * Valida a superfície com `validateGenerativeSurface`, renderiza apenas
 * componentes do allowlist (texto, dados, gráficos, diagramas, imagem, formulário)
 * e bloqueia estaticamente eval / new Function / import dinâmico — nenhum
 * deles é referenciado ou exposto aos componentes filhos.
 *
 * Estados da superfície: draft → streaming → ready → running → awaiting_approval
 * → complete | error | cancelled.
 */

import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle, Image, Layout, List, Loader2, Play, SlideHorizontal, Square, User } from "lucide-react";
import { validateGenerativeSurface, type GenerativeSurface, type GenerativeComponent } from "../../../shared/buddy-contracts";
import { useT } from "../../../lib/i18n";
import { cx } from "../../../lib/format";

/** Tipos de componente permitidos (allowlist estático). */
const GENERATIVE_ALLOWLIST: Record<string, true> = {
	texto: true,
	dados: true,
	graficos: true,
	diagramas: true,
	imagem: true,
	formulario: true,
} as const;

type GenerativeComponentType = keyof typeof GENERATIVE_ALLOWLIST;

/** Estados válidos do ciclo de vida da superfície. */
type SurfaceState = GenerativeSurface["state"];

/* ------------------------------------------------------------------ */
/* Blocos de estado                                                   */
/* ------------------------------------------------------------------ */

function DraftBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-muted)] p-3 text-xs text-[var(--omsk-muted-foreground)]">
			<Play size={14} className="mr-1.5 shrink-0" />
			{t("generative.state.draft", { default: "Rascunho — superfície aguardando conteúdo" })}
		</section>
	);
}

function StreamingBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-accent)] bg-[var(--omsk-accent)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-accent)] animate-pulse">
			<Loader2 size={14} className="shrink-0 animate-spin" />
			{t("generative.state.streaming", { default: "Streaming — renderizando componentes em tempo real" })}
		</section>
	);
}

function ReadyBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-success)] bg-[var(--omsk-success)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-success)]">
			<CheckCircle size={14} className="shrink-0" />
			{t("generative.state.ready", { default: "Pronto — superfície pronta para interação" })}
		</section>
	);
}

function RunningBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-warning)] animate-pulse">
			<Loader2 size={14} className="shrink-0 animate-spin" />
			{t("generative.state.running", { default: "Em execução — componente ativo no servidor" })}
		</section>
	);
}

function AwaitingApprovalBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-warning)]">
			<User size={14} className="shrink-0" />
			{t("generative.state.awaiting_approval", { default: "Aguardando aprovação — ação requer confirmação" })}
		</section>
	);
}

function CompleteBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-success)] bg-[var(--omsk-success)]/10 p-3 flex items-center gap-2 text-xs text-[var(--omsk-success)]">
			<CheckCircle size={14} className="shrink-0" />
			{t("generative.state.complete", { default: "Concluído" })}
		</section>
	);
}

function ErrorBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-error)] bg-[var(--omsk-error)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-error)]">
			<AlertCircle size={14} className="shrink-0" />
			{t("generative.state.error", { default: "Erro na superfície generativa" })}
		</section>
	);
}

function CancelledBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-muted)] bg-[var(--omsk-muted)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-muted-foreground)]">
			<SlideHorizontal size={14} className="shrink-0" />
			{t("generative.state.cancelled", { default: "Cancelado" })}
		</section>
	);
}

const STATE_BANNERS: Record<SurfaceState, React.ComponentType<{ surface: GenerativeSurface }>> = {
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
/* Componentes do allowlist                                           */
/* ------------------------------------------------------------------ */

function TextBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const value = typeof component.props?.texto === "string" ? component.props.texto : typeof component.props?.text === "string" ? component.props.text : String(component.props?.conteudo ?? "");
	return (
		<div className="omsk-gen-component omsk-gen-texto rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-sm text-[var(--omsk-text)] whitespace-pre-wrap break-words">
			{value}
		</div>
	);
}

function DataBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const dados = component.props?.dados ?? component.props?.data ?? component.props?.itens;
	const rows = Array.isArray(dados) ? dados : dados ? [dados] : [];
	return (
		<div className="omsk-gen-component omsk-gen-dados rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<div className="flex items-center gap-2 mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">
				<List size={12} />
				{t("generative.kind.dados", { default: "Dados" })}
			</div>
			<div className="overflow-x-auto text-sm text-[var(--omsk-text)]">
				<pre className="whitespace-pre-wrap break-words font-mono text-omsk-xs">
					{JSON.stringify(rows, null, 2)}
				</pre>
			</div>
		</div>
	);
}

function GraficosBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const tipo = String(component.props?.tipo ?? component.props?.chartType ?? "barra");
	const dados = component.props?.dados ?? component.props?.data ?? [];
	return (
		<div className="omsk-gen-component omsk-gen-graficos rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<div className="flex items-center gap-2 mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">
				<Layout size={12} />
				{t("generative.kind.graficos", { default: "Gráficos" })}
			</div>
			<div className="h-32 flex items-center justify-center rounded border border-dashed border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/5 text-xs text-[var(--omsk-muted-foreground)]">
				Gráfico: {tipo} ({Array.isArray(dados) ? dados.length : 0} entradas)
			</div>
		</div>
	);
}

function DiagramasBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const tipo = String(component.props?.tipo ?? component.props?.diagramType ?? "fluxo");
	return (
		<div className="omsk-gen-component omsk-gen-diagramas rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<div className="flex items-center gap-2 mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">
				<SlideHorizontal size={12} />
				{t("generative.kind.diagramas", { default: "Diagramas" })}
			</div>
			<div className="h-32 flex items-center justify-center rounded border border-dashed border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/5 text-xs text-[var(--omsk-muted-foreground)]">
				Diagrama: {tipo}
			</div>
		</div>
	);
}

function ImagemBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const src = typeof component.props?.src === "string" ? component.props.src : typeof component.props?.url === "string" ? component.props.url : "";
	const alt = typeof component.props?.alt === "string" ? component.props.alt : typeof component.props?.legenda === "string" ? component.props.legenda : t("generative.alt.imagem", { default: "Imagem generativa" });
	if (!src) {
		return (
			<div className="omsk-gen-component omsk-gen-imagem rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-xs text-[var(--omsk-muted-foreground)]">
				{t("generative.imagem.semFonte", { default: "Imagem sem fonte definida" })}
			</div>
		);
	}
	return (
		<div className="omsk-gen-component omsk-gen-imagem rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 flex flex-col items-center gap-2">
			<img src={src} alt={alt} className="max-w-full max-h-64 rounded object-contain border border-[var(--omsk-border-muted)]" loading="lazy" decoding="async" />
			{alt && <span className="text-xs text-[var(--omsk-muted-foreground)]">{alt}</span>}
		</div>
	);
}

function FormularioBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const campos = Array.isArray(component.props?.campos) ? component.props.campos : Array.isArray(component.props?.fields) ? component.props.fields : [];
	const titulo = typeof component.props?.titulo === "string" ? component.props.titulo : typeof component.props?.title === "string" ? component.props.title : t("generative.formulario.titulo", { default: "Formulário" });
	return (
		<div className="omsk-gen-component omsk-gen-formulario rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<div className="mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">{titulo}</div>
			<div className="space-y-2 text-sm">
				{campos.map((campo, index) => {
					const nome = typeof campo === "string" ? campo : typeof campo?.nome === "string" ? campo.nome : typeof campo?.label === "string" ? campo.label : t("generative.formulario.campo", { default: "Campo", count: index + 1 });
					const tipo = typeof campo === "object" && campo !== null && typeof (campo as Record<string, unknown>).tipo === "string" ? (campo as Record<string, unknown>).tipo : typeof campo === "object" && campo !== null && typeof (campo as Record<string, unknown>).type === "string" ? (campo as Record<string, unknown>).type : "texto";
					return (
						<div key={index} className="flex flex-col gap-1">
							<label className="text-xs font-mono text-[var(--omsk-text)]">{nome}</label>
							<input
								className="rounded border border-[var(--omsk-border)] bg-[var(--omsk-input-bg)] px-2 py-1 text-xs text-[var(--omsk-text)] focus:outline-none focus:ring-1 focus:ring-[var(--omsk-accent)]"
								type={tipo === "senha" || tipo === "password" ? "password" : "text"}
								readOnly
								disabled
								placeholder={nome}
							/>
						</div>
					);
				})}
				{campos.length === 0 && (
					<div className="text-xs text-[var(--omsk-muted-foreground)] italic">{t("generative.formulario.semCampos", { default: "Sem campos definidos" })}</div>
				)}
			</div>
		</div>
	);
}

/** Mapa declarativo: tipo do allowlist → componente React. */
const ALLOWLIST_RENDERERS: Record<GenerativeComponentType, React.ComponentType<{ component: GenerativeComponent }>> = {
	texto: TextBlock,
	dados: DataBlock,
	graficos: GraficosBlock,
	diagramas: DiagramasBlock,
	imagem: ImagemBlock,
	formulario: FormularioBlock,
};

function UnknownComponent({ component }: { component: GenerativeComponent }) {
	const t = useT();
	return (
		<div className="omsk-gen-component omsk-gen-bloqueado rounded-md border border-dashed border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/5 p-3 text-xs text-[var(--omsk-muted-foreground)] font-mono">
			{t("generative.componente.bloqueado", { default: "Componente não permitido no allowlist" })}: <span className="truncate">{component.type}</span>
		</div>
	);
}

function renderComponent(component: GenerativeComponent): JSX.Element {
	const type = (component.type ?? "").toLowerCase().trim();
	const allowed = Object.prototype.hasOwnProperty.call(GENERATIVE_ALLOWLIST, type);
	const Renderer = allowed ? ALLOWLIST_RENDERERS[type as GenerativeComponentType] : UnknownComponent;
	return <Renderer key={component.id} component={component} />;
}

/* ------------------------------------------------------------------ */
/* Componente raiz                                                    */
/* ------------------------------------------------------------------ */

interface GenerativeRendererProps {
	surface: unknown;
	onAction?: (actionId: string, actionType: string) => void;
	onApprove?: (actionId: string) => void;
	onDeny?: (actionId: string) => void;
}

export function GenerativeRenderer({ surface, onAction, onApprove, onDeny }: GenerativeRendererProps) {
	const t = useT();
	const [error, setError] = useState<string | null>(null);

	const validated = useMemo(() => {
		try {
			return validateGenerativeSurface(surface);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Superfície generativa inválida");
			return null;
		}
	}, [surface]);

	if (error) {
		return (
			<section className="omsk-generative-panel rounded-md border border-[var(--omsk-error)] bg-[var(--omsk-error)]/5 p-4 text-sm text-[var(--omsk-error)]">
				<AlertCircle size={16} className="mr-2 shrink-0" />
				{t("generative.erro.validacao", { default: "Erro de validação da superfície generativa" })}: {error}
			</section>
		);
	}

	if (!validated) {
		return null;
	}

	const { state, components, actions, title } = validated;

	const Banner = STATE_BANNERS[state];
	const isTerminal = state === "complete" || state === "error" || state === "cancelled";

	return (
		<section className="omsk-generative-panel rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] flex flex-col h-full">
			<div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--omsk-border)] bg-[var(--omsk-bg)]/50 shrink-0">
				<h3 className="font-mono text-xs text-[var(--omsk-text)]">{title}</h3>
				<span className="flex items-center gap-1 px-2 py-0.5 rounded text-[var(--omsk-text-omsk-xs)] font-mono border border-[var(--omsk-border)]">
					<span className="w-1.5 h-1.5 rounded-full shrink-0" className={cx(state === "streaming" || state === "running" ? "bg-[var(--omsk-accent)] animate-pulse" : "bg-[var(--omsk-muted)]")}></span>
					{state}
				</span>
				{isTerminal && <CheckCircle size={14} className="shrink-0 text-[var(--omsk-success)]" />}
			</div>

			<div className="flex-1 overflow-y-auto p-3">
				<Banner surface={validated} />
				{components.length === 0 && !isTerminal && (
					<div className="mt-3 text-xs text-[var(--omsk-muted-foreground)] italic">
						{t("generative.semComponentes", { default: "Nenhum componente renderizado" })}
					</div>
				)}
				<div className="mt-3 space-y-2">
					{components.map(renderComponent)}
				</div>
			</div>

			{actions.length > 0 && !isTerminal && (
				<div className="border-t border-[var(--omsk-border)] bg-[var(--omsk-bg)]/50 p-3 shrink-0">
					<div className="mb-2 text-xs font-mono text-[var(--omsk-dim)] uppercase tracking-wider">{t("generative.acoes", { default: "Ações" })}</div>
					<div className="flex flex-wrap gap-2">
						{actions.map(action => {
							const requiresApproval = Boolean(action.requiresApproval);
							return (
								<button
									key={action.id}
									onClick={() => {
										if (requiresApproval) {
											onApprove?.(action.id);
											onDeny?.(action.id);
										} else {
											onAction?.(action.id, action.type);
										}
									}}
									className={cx(
										"inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[var(--omsk-text-omsk-xs)] font-mono",
										requiresApproval
											? "border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/5 text-[var(--omsk-warning)] hover:bg-[var(--omsk-warning)]/10"
											: "border-[var(--omsk-border)] bg-[var(--omsk-bg)] text-[var(--omsk-text)] hover:bg-[var(--omsk-muted)]",
									)}
									disabled={isTerminal}
								>
									{requiresApproval ? (
										<>
											<User size={12} className="shrink-0" />
											{action.type}
										</>
									} : (
										<>
											<Play size={12} className="shrink-0" />
											{action.type}
										</>
									)}
								</button>
							);
						})}
					</div>
				</div>
			)}
		</section>
	);
}

export { GENERATIVE_ALLOWLIST };
export type { GenerativeComponentType, SurfaceState };
