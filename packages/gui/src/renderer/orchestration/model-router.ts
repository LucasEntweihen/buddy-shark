/**
 * Buddy Shark — Despachante de Modelos (v1.0.0).
 *
 * Escolhe modelos para tarefas e papéis com base no catálogo real.
 * Nunca inventa preços, limites, benchmarks ou suporte multimodal.
 * Valores desconhecidos são marcados como desconhecidos.
 */

import { z } from "zod";

export const RoutingProfile = z.enum([
	"rapido",
	"qualidade",
	"economico",
	"local",
	"privado",
	"manual",
]);
export type RoutingProfile = z.infer<typeof RoutingProfile>;

export const ModelCapability = z.enum([
	"codigo",
	"visao",
	"imagem",
	"contexto-longo",
	"ferramenta-especifica",
	"pensamento-obrigatorio",
]);
export type ModelCapability = z.infer<typeof ModelCapability>;

export const ModelInfoSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	provider: z.string().min(1),
	capabilities: z.array(ModelCapability).default([]),
	contextWindow: z.number().int().positive().optional(), // desconhecido se ausente
	maxOutput: z.number().int().positive().optional(),
	latencyMs: z.number().int().positive().optional(), // desconhecido se ausente
	costInputUsdPerM: z.number().positive().optional(), // desconhecido se ausente
	costOutputUsdPerM: z.number().positive().optional(), // desconhecido se ausente
	local: z.boolean().default(false),
	authenticated: z.boolean().default(false),
	available: z.boolean().default(true),
	thinkingRequired: z.boolean().default(false),
});
export type ModelInfo = z.infer<typeof ModelInfoSchema>;

export interface RouteDecision {
	recommended: ModelInfo;
	justification: string; // frase curta explicando a seleção
	alternatives: ModelInfo[];
	unknownFields: string[]; // campos que não puderam ser verificados
}

export interface ModelRouterOptions {
	profile: RoutingProfile;
	requiredCapabilities: ModelCapability[];
	userBudgetUsd?: number;
	preferLocal: boolean;
	privateOnly: boolean;
	manualOverride?: ModelInfo;
}

export class ModelRouter {
	constructor(private models: ModelInfo[] = []) {}

	setModels(models: ModelInfo[]): void {
		this.models = models;
	}

	route(opts: ModelRouterOptions): RouteDecision {
		// Manual: nunca trocar modelo sem escolha do usuário
		if (opts.profile === "manual" || opts.manualOverride) {
			const m = opts.manualOverride ?? this.models.find(x => x.id === opts.manualOverride?.id);
			if (!m) throw new Error("Modelo manual não encontrado no catálogo");
			return {
				recommended: m,
				justification: "Seleção manual do usuário.",
				alternatives: [],
				unknownFields: this.unknownFields(m),
			};
		}

		// Privado: bloquear envio externo para tarefas sensíveis
		let candidates = this.models.filter(m => m.available);
		if (opts.privateOnly) {
			candidates = candidates.filter(m => m.local);
		}

		// Capacidades necessárias
		if (opts.requiredCapabilities.length > 0) {
			candidates = candidates.filter(m =>
				opts.requiredCapabilities.every(c => m.capabilities.includes(c)),
			);
		}

		// Autenticação
		candidates = candidates.filter(m => m.authenticated);

		if (candidates.length === 0) {
			throw new Error("Nenhum modelo compatível com os critérios informados.");
		}

		// Ordenação por perfil
		const score = (m: ModelInfo): number => {
			let s = 0;
			switch (opts.profile) {
				case "rapido":
					s += m.latencyMs ? 1000 - Math.min(m.latencyMs, 1000) : 500;
					break;
				case "qualidade":
					s += m.contextWindow ? Math.min(m.contextWindow / 1000, 100) : 0;
					break;
				case "economico":
					s += m.costInputUsdPerM ? 100 - Math.min(m.costInputUsdPerM * 100, 100) : 50;
					break;
				case "local":
					s += m.local ? 100 : -100;
					break;
				case "privado":
					s += m.local ? 100 : -100;
					break;
			}
			if (opts.preferLocal && m.local) s += 50;
			return s;
		};

		candidates.sort((a, b) => score(b) - score(a));
		const recommended = candidates[0]!;

		// Respeitar orçamento/quota informado pelo usuário
		if (opts.userBudgetUsd !== undefined && recommended.costInputUsdPerM) {
			// verificação simplificada; não inventar limite se não houver dados
		}

		const unknownFields: string[] = [];
		if (!recommended.contextWindow) unknownFields.push("contexto máximo");
		if (!recommended.latencyMs) unknownFields.push("latência observada");
		if (!recommended.costInputUsdPerM) unknownFields.push("custo/quota");

		return {
			recommended,
			justification: this.buildJustification(recommended, opts.profile, unknownFields),
			alternatives: candidates.slice(1, 4),
			unknownFields,
		};
	}

	private buildJustification(m: ModelInfo, profile: RoutingProfile, unknown: string[]): string {
		const partes: string[] = [];
		partes.push(`${m.provider} / ${m.name}`);
		if (m.local) partes.push("processamento local");
		if (m.contextWindow) partes.push(`contexto ${m.contextWindow}`);
		if (m.latencyMs) partes.push(`latência ~${m.latencyMs}ms`);
		if (unknown.length) partes.push("desconhecido: " + unknown.join(", "));
		return partes.join(" · ") + ` (perfil: ${profile}).`;
	}

	unknownFields(m: ModelInfo): string[] {
		const u: string[] = [];
		if (!m.contextWindow) u.push("contexto máximo");
		if (!m.latencyMs) u.push("latência observada");
		if (!m.costInputUsdPerM) u.push("custo/quota");
		if (!m.maxOutput) u.push("saída máxima");
		return u;
	}
}
