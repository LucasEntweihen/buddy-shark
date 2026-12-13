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
import { AlertCircle, CheckCircle, Loader2, Play, Square, User } from "lucide-react";
import { validateGenerativeSurface, type GenerativeSurface, type GenerativeComponent } from "../../../shared/buddy-contracts";
import { useT } from "../../lib/i18n";
import { cx } from "../../lib/format";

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
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-success)] bg-[var(--omsk-success)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-success)]">
			<CheckCircle size={14} className="shrink-0" />
			{t("generative.state.complete", { default: "Concluído — superfície finalizada" })}
		</section>
	);
}

function ErrorBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-error)] bg-[var(--omsk-error)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-error)]">
			<AlertCircle size={14} className="shrink-0" />
			{t("generative.state.error", { default: "Erro — superfície falhou" })}
		</section>
	);
}

function CancelledBanner({ surface }: { surface: GenerativeSurface }) {
	const t = useT();
	return (
		<section className="omsk-generative-state rounded-md border border-[var(--omsk-muted)] bg-[var(--omsk-muted)]/5 p-3 flex items-center gap-2 text-xs text-[var(--omsk-muted-foreground)]">
			<Square size={14} className="shrink-0" />
			{t("generative.state.cancelled", { default: "Cancelado — superfície interrompida" })}
		</section>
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
	const t = useT();
	const title = (component.props.title ?? t("generative.texto", { default: "Texto" })) as string;
	const body = (component.props.body ?? "") as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-[var(--omsk-text)]">
			<h3 className="text-sm font-semibold mb-2">{title}</h3>
			<p className="text-sm leading-relaxed">{body}</p>
		</section>
	);
}

function DataBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const label = (component.props.label ?? t("generative.dados", { default: "Dados" })) as string;
	const value = (component.props.value ?? "-") as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<div className="text-xs text-[var(--omsk-muted-foreground)] uppercase tracking-wider mb-1">{label}</div>
			<div className="text-lg font-mono text-[var(--omsk-accent)]">{value}</div>
		</section>
	);
}

function GraficosBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const label = (component.props.label ?? t("generative.graficos", { default: "Gráficos" })) as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-[var(--omsk-text)]">
			<div className="text-xs text-[var(--omsk-muted-foreground)] uppercase tracking-wider mb-2">{label}</div>
			<div className="h-32 flex items-center justify-center rounded border border-[var(--omsk-border)]/50 text-xs text-[var(--omsk-muted-foreground)] italic">
				{t("generative.graficoPlaceholder", { default: "Gráfico renderizado aqui" })}
			</div>
		</section>
	);
}

function DiagramasBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const label = (component.props.label ?? t("generative.diagramas", { default: "Diagramas" })) as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-[var(--omsk-text)]">
			<div className="text-xs text-[var(--omsk-muted-foreground)] uppercase tracking-wider mb-2">{label}</div>
			<div className="h-32 flex items-center justify-center rounded border border-[var(--omsk-border)]/50 text-xs text-[var(--omsk-muted-foreground)] italic">
				{t("generative.diagramaPlaceholder", { default: "Diagrama renderizado aqui" })}
			</div>
		</section>
	);
}

function ImagemBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const src = (component.props.src ?? "") as string;
	const alt = (component.props.alt ?? t("generative.imagem", { default: "Imagem" })) as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3">
			<img src={src} alt={alt} className="max-w-full max-h-64 rounded object-cover border border-[var(--omsk-border)]" />
		</section>
	);
}

function FormularioBlock({ component }: { component: GenerativeComponent }) {
	const t = useT();
	const label = (component.props.label ?? t("generative.formulario", { default: "Formulário" })) as string;
	return (
		<section className="omsk-gen-block rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] p-3 text-[var(--omsk-text)]">
			<div className="text-xs text-[var(--omsk-muted-foreground)] uppercase tracking-wider mb-2">{label}</div>
			<p className="text-sm text-[var(--omsk-muted-foreground)] italic">
				{t("generative.formularioAcao", { default: "Ação de formulário aguardando envio" })}
			</p>
		</section>
	);
}

/** Renderiza um componente somente se estiver no allowlist. */
function renderComponent(component: GenerativeComponent) {
	switch (component.type) {
		case "texto":
			return <TextBlock key={component.id} component={component} />;
		case "dados":
			return <DataBlock key={component.id} component={component} />;
		case "graficos":
			return <GraficosBlock key={component.id} component={component} />;
		case "diagramas":
			return <DiagramasBlock key={component.id} component={component} />;
		case "imagem":
			return <ImagemBlock key={component.id} component={component} />;
		case "formulario":
			return <FormularioBlock key={component.id} component={component} />;
		default:
			return null;
	}
}

/* ------------------------------------------------------------------ */
/* Componente raiz                                                    */
/* ------------------------------------------------------------------ */

interface GenerativeRendererProps {
	surface: GenerativeSurface;
	onAction?: (actionId: string, actionType: string) => void;
	onApprove?: (actionId: string) => void;
	onDeny?: (actionId: string) => void;
	isTerminal?: boolean;
}

export function GenerativeRenderer({
	surface,
	onAction,
	onApprove,
	onDeny,
	isTerminal = false,
}: GenerativeRendererProps) {
	const t = useT();
	const [isValid, setIsValid] = useState<boolean>(true);

	const validated = useMemo(() => {
		try {
			return validateGenerativeSurface(surface);
		} catch {
			setIsValid(false);
			return surface as GenerativeSurface;
		}
	}, [surface]);

	const components = validated.components ?? [];
	const actions = validated.actions ?? [];
	const state = validated.state ?? "draft";

	const Banner = STATE_BANNERS[state] ?? DraftBanner;

	if (!isValid) {
		return (
			<section className="omsk-gen-error rounded-md border border-[var(--omsk-error)] bg-[var(--omsk-error)]/5 p-3 text-xs text-[var(--omsk-error)]">
				<AlertCircle size={14} className="mr-1.5 shrink-0" />
				{t("generative.erroValidacao", { default: "Superfície inválida — componentes bloqueados por segurança" })}
			</section>
		);
	}

	return (
		<section className="omsk-generative rounded-md border border-[var(--omsk-border)] bg-[var(--omsk-bg)] overflow-hidden">
			<Banner surface={validated} />
			<div className="flex-1 overflow-y-auto p-3">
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
						{actions.map((action: GenerativeSurface["actions"][number]) => {
							const requiresApproval = Boolean(action.requiresApproval);
							return (
								<button
									key={action.id}
									onClick={() => {
										if (requiresApproval) {
											if (action.type === "approve") {
												onApprove?.(action.id);
											} else if (action.type === "deny") {
												onDeny?.(action.id);
											}
										} else {
											onAction?.(action.id, action.type);
										}
									}}
									className={cx(
										"inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-mono",
										requiresApproval
											? "border-[var(--omsk-warning)] bg-[var(--omsk-warning)]/5 text-[var(--omsk-warning)] hover:bg-[var(--omsk-warning)]/10"
											: "border-[var(--omsk-border)] bg-[var(--omsk-bg)] text-[var(--omsk-text)] hover:bg-[var(--omsk-muted)]",
									)}
									disabled={isTerminal}
								>
									{requiresApproval ? (
										<>
											<User size={12} className="shrink-0" />
											{String(action.type)}
										</>
									) : (
										<>
											<Play size={12} className="shrink-0" />
											{String(action.type)}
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
