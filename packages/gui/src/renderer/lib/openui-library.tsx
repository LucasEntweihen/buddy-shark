/// <reference types="react/jsx-runtime" />

/**
 * Buddy Shark — Biblioteca de componentes OpenUI (Generative UI).
 *
 * Define os componentes permitidos para o modelo gerar OpenUI Lang.
 * Cada componente tem nome estável, schema Zod preciso, renderer real e
 * contrato documentado. Não permite props: Record<string, unknown> genérico.
 *
 * Fonte única obrigatória: https://github.com/thesysdev/openui
 * Pacote usado: @openuidev/react-lang (defineComponent, createLibrary)
 */

import { z } from "zod";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// Tipos internos da biblioteca (adapter para a API do @openuidev/react-lang)
// ---------------------------------------------------------------------------

export interface OpenUIComponentDefinition {
	name: string;
	description: string;
	props: z.ZodTypeAny;
	component: (props: Record<string, unknown>) => ReactNode | null;
}

export interface OpenUILibrary {
	components: OpenUIComponentDefinition[];
	root: string;
	version: string;
	generatePrompt: () => string;
	validateComponent: (type: string, props: unknown) => { ok: boolean; error?: string };
}

// ---------------------------------------------------------------------------
// Definições de componentes (padrão inicial: 8 componentes com fluxo completo)
// ---------------------------------------------------------------------------

interface MetricProps {
	label?: string;
	value?: string | number;
	detail?: string;
}

export const MetricView = ({ props }: { props: Record<string, unknown> }) => {
	const { label, value, detail } = props as unknown as MetricProps;
	return (
		<div
			style={{
				border: "1px solid var(--omsk-border, #e5e7eb)",
				borderRadius: "8px",
				padding: "12px",
				background: "var(--omsk-bg, #ffffff)",
			}}
		>
			<div style={{ fontSize: "0.85rem", color: "var(--omsk-text-secondary, #6b7280)" }}>{label}</div>
			<div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--omsk-text, #111827)" }}>{value}</div>
			{detail && (
				<div style={{ fontSize: "0.8rem", color: "var(--omsk-text-muted, #9ca3af)", marginTop: "4px" }}>
					{detail}
				</div>
			)}
		</div>
	);
};

interface TextBlockProps {
	text?: string;
}

export const TextBlockView = ({ props }: { props: Record<string, unknown> }) => {
	const { text } = props as unknown as TextBlockProps;
	return <div style={{ whiteSpace: "pre-wrap", color: "var(--omsk-text, #111827)" }}>{text}</div>;
};

interface CalloutProps {
	title?: string;
	body?: string;
	kind?: "info" | "warning" | "error";
}

export const CalloutView = ({ props }: { props: Record<string, unknown> }) => {
	const { title, body, kind } = props as unknown as CalloutProps;
	const color = kind === "warning" ? "#f59e0b" : kind === "error" ? "#ef4444" : "#3b82f6";
	return (
		<div
			style={{
				borderLeft: `4px solid ${color}`,
				background: "var(--omsk-bg, #ffffff)",
				padding: "12px",
				borderRadius: "0 8px 8px 0",
				color: "var(--omsk-text, #111827)",
			}}
		>
			{title && <div style={{ fontWeight: 700, marginBottom: "4px" }}>{title}</div>}
			<div>{body}</div>
		</div>
	);
};

interface CardProps {
	title?: string;
	children?: ReactNode;
}

export const CardView = ({ props }: { props: Record<string, unknown> }) => {
	const { title, children } = props as unknown as CardProps;
	return (
		<div
			style={{
				border: "1px solid var(--omsk-border, #e5e7eb)",
				borderRadius: "8px",
				padding: "16px",
				background: "var(--omsk-bg, #ffffff)",
			}}
		>
			{title && <div style={{ fontWeight: 700, marginBottom: "8px" }}>{title}</div>}
			{children}
		</div>
	);
};

interface StackProps {
	children?: ReactNode;
	gap?: string;
}

export const StackView = ({ props }: { props: Record<string, unknown> }) => {
	const { children, gap } = props as unknown as StackProps;
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: gap ?? "8px",
				color: "var(--omsk-text, #111827)",
			}}
		>
			{children}
		</div>
	);
};

interface TableProps {
	columns?: string[];
	rows?: Record<string, unknown>[];
}

export const TableView = ({ props }: { props: Record<string, unknown> }) => {
	const { columns, rows } = props as unknown as TableProps;
	if (!columns || !rows) return <div>Tabela sem dados</div>;
	return (
		<div style={{ overflowX: "auto", color: "var(--omsk-text, #111827)" }}>
			<table style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr>
						{columns.map((c) => (
							<th key={c} style={{ border: "1px solid #ddd", padding: "8px", textAlign: "left" }}>
								{c}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, i) => (
						<tr key={i} style={{ borderBottom: "1px solid #eee" }}>
							{columns.map((c) => {
								const cell = row[c];
								return (
									<td key={c} style={{ border: "1px solid #ddd", padding: "8px" }}>
										{cell == null ? "" : String(cell)}
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
};

interface ApprovalFormProps {
	title?: string;
	description?: string;
	actionId?: string;
}

type OmskRpc = {
	command?: (cmd: unknown) => Promise<unknown>;
};

declare global {
	interface Window {
		omsk?: {
			rpc?: OmskRpc;
		};
	}
}

export const ApprovalFormView = ({ props }: { props: Record<string, unknown> }) => {
	const { title, description, actionId } = props as unknown as ApprovalFormProps;
	return (
		<div
			style={{
				border: "2px dashed var(--omsk-warning, #f59e0b)",
				borderRadius: "8px",
				padding: "16px",
				background: "var(--omsk-bg, #ffffff)",
				color: "var(--omsk-text, #111827)",
			}}
		>
			<div style={{ fontWeight: 700, marginBottom: "4px" }}>{title}</div>
			{description && <div style={{ marginBottom: "12px", color: "var(--omsk-text-secondary, #6b7280)" }}>{description}</div>}
			<div style={{ display: "flex", gap: "8px" }}>
				<button
					onClick={() => {
						const rpc = window.omsk?.rpc;
						if (rpc?.command) {
							void rpc.command({ type: "generative_action_approve", actionId });
						} else {
							console.warn("RPC não disponível");
						}
					}}
					style={{ background: "#10b981", color: "#fff", border: "none", padding: "8px 16px", borderRadius: "4px", cursor: "pointer" }}
				>
					Aprovar
				</button>
				<button
					onClick={() => {
						const rpc = window.omsk?.rpc;
						if (rpc?.command) {
							void rpc.command({ type: "generative_action_deny", actionId });
						} else {
							console.warn("RPC não disponível");
						}
					}}
					style={{ background: "#ef4444", color: "#fff", border: "none", padding: "8px 16px", borderRadius: "4px", cursor: "pointer" }}
				>
					Recusar
				</button>
			</div>
		</div>
	);
};

interface SourceCitationProps {
	source?: string;
	path?: string;
	line?: number;
}

export const SourceCitationView = ({ props }: { props: Record<string, unknown> }) => {
	const { source, path, line } = props as unknown as SourceCitationProps;
	return (
		<div
			style={{
				fontSize: "0.8rem",
				color: "var(--omsk-text-muted, #9ca3af)",
				borderTop: "1px solid var(--omsk-border-muted, #e5e7eb)",
				marginTop: "8px",
				paddingTop: "4px",
			}}
		>
			{source} {path ? `— ${path}` : ""} {line ? `:${line}` : ""}
		</div>
	);
};

// ---------------------------------------------------------------------------
// Biblioteca principal
// ---------------------------------------------------------------------------

export const buddyUiLibrary: OpenUILibrary = {
	components: [
		{
			name: "Metric",
			description: "Mostra uma métrica com valor, rótulo e contexto de comparação.",
			props: z.object({
				label: z.string().min(1).max(120),
				value: z.union([z.string().max(80), z.number().finite()]),
				detail: z.string().max(500).optional(),
			}),
			component: MetricView,
		},
		{
			name: "TextBlock",
			description: "Bloco de texto simples com suporte a quebra de linha.",
			props: z.object({
				text: z.string().max(10_000),
			}),
			component: TextBlockView,
		},
		{
			name: "Callout",
			description: "Caixa de destaque com título, corpo e tipo (info/warning/error).",
			props: z.object({
				title: z.string().max(200).optional(),
				body: z.string().max(5_000),
				kind: z.enum(["info", "warning", "error"]).default("info"),
			}),
			component: CalloutView,
		},
		{
			name: "Card",
			description: "Card com título e conteúdo filho.",
			props: z.object({
				title: z.string().max(200).optional(),
				children: z.any().optional(),
			}),
			component: CardView,
		},
		{
			name: "Stack",
			description: "Container vertical com espaçamento entre filhos.",
			props: z.object({
				children: z.any().optional(),
				gap: z.string().optional(),
			}),
			component: StackView,
		},
		{
			name: "Table",
			description: "Tabela de dados com colunas e linhas.",
			props: z.object({
				columns: z.array(z.string()).min(1),
				rows: z.array(z.record(z.unknown())).min(1),
			}) as unknown as z.ZodType<any, any, any>,
			component: TableView,
		},
		{
			name: "ApprovalForm",
			description: "Formulário de aprovação que requer confirmação do usuário antes de executar ação.",
			props: z.object({
				title: z.string().min(1).max(200),
				description: z.string().max(1_000).optional(),
				actionId: z.string().min(1),
			}),
			component: ApprovalFormView,
		},
		{
			name: "SourceCitation",
			description: "Citação de origem com fonte, caminho e linha.",
			props: z.object({
				source: z.string().max(200),
				path: z.string().max(500).optional(),
				line: z.number().int().positive().optional(),
			}),
			component: SourceCitationView,
		},
	],
	root: "Stack",
	version: "1.0.0",

	generatePrompt(): string {
		const componentsDesc = this.components
			.map((c) => {
				const propsDesc = Object.entries(c.props._def.shape() as Record<string, unknown>)
					.map(([key]) => `  - ${key}`)
					.join("\n");
				return `- ${c.name}: ${c.description}\n${propsDesc}`;
			})
			.join("\n\n");

		return `Você é o agente de Generative UI do Buddy Shark.

TAREFA: Quando a UI generativa acrescentar valor, gere um programa OpenUI Lang usando apenas os componentes registrados nesta biblioteca.

COMPONENTES PERMITIDOS:
${componentsDesc}

REGRAS:
- Use APENAS componentes listados acima (pelo nome exato).
- Não gere props fora do schema de cada componente.
- Não use props: Record<string, unknown> genérico.
- O componente raiz é "Stack".
- Para ações que exigem aprovação, use "ApprovalForm" com um actionId.
- Sempre cite fontes com "SourceCitation" quando usar dados externos.
- Retorne texto normal quando a UI não acrescentar valor.
- Não gere HTML, JavaScript ou componentes React arbitrários.
`;
	},

	validateComponent(type: string, props: unknown): { ok: boolean; error?: string } {
		const def = this.components.find((c) => c.name === type);
		if (!def) return { ok: false, error: `Componente "${type}" não registrado na biblioteca OpenUI` };
		const result = def.props.safeParse(props);
		if (!result.success) {
			return { ok: false, error: result.error.errors.map((e) => e.message).join(", ") };
		}
		return { ok: true };
	},
};
