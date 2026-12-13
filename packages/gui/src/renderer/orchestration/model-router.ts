/**
 * Buddy Shark — Despachante de modelos (model router).
 *
 * Ordena modelos candidatos por um perfil de escolha com critérios de ordem
 * configurável. Não inventa preços, limites de contexto ou qualidade:
 * campos ausentes são marcados como desconhecidos e nunca pontuados como se
 * fossem conhecidos. Cada execução é um cálculo puro (não é um processo
 * permanente): recebe catálogo + provedores + restrições e devolve uma lista
 * rankeada com justificativas por modelo.
 *
 * Critérios (ordem configurável):
 *  1. capacidades necessárias
 *  2. disponibilidade/auth
 *  3. limites de contexto
 *  4. qualidade histórica
 *  5. latência observada
 *  6. custo/quota
 *  7. preferência local/privacidade
 *  8. orçamento do usuário
 *
 * Perfis: Rápido, Qualidade, Econômico, Local, Privado, Manual.
 */

import { z } from "zod";
import type { ModelInfo, ProviderInfo, ThinkingLevel } from "../../shared/rpc-types";

// ============================================================================
// Identificadores de critério
// ============================================================================

export const CriterionIdSchema = z.enum([
	"capabilities",
	"availability",
	"contextWindow",
	"historicalQuality",
	"latency",
	"costQuota",
	"localPrivacy",
	"userBudget",
]);

export type CriterionId = z.infer<typeof CriterionIdSchema>;

export const ALL_CRITERIA: readonly CriterionId[] = [
	"capabilities",
	"availability",
	"contextWindow",
	"historicalQuality",
	"latency",
	"costQuota",
	"localPrivacy",
	"userBudget",
] as const;

export const CRITERION_LABELS: Readonly<Record<CriterionId, string>> = {
	capabilities: "Capacidades necessárias",
	availability: "Disponibilidade / auth",
	contextWindow: "Limites de contexto",
	historicalQuality: "Qualidade histórica",
	latency: "Latência observada",
	costQuota: "Custo / quota",
	localPrivacy: "Preferência local / privacidade",
	userBudget: "Orçamento do usuário",
} as const;

// ============================================================================
// Perfis de despacho
// ============================================================================

export const RouterProfileSchema = z.enum([
	"rapido",
	"qualidade",
	"economico",
	"local",
	"privado",
	"manual",
]);

export type RouterProfile = z.infer<typeof RouterProfileSchema>;

export const PROFILE_LABELS: Readonly<Record<RouterProfile, string>> = {
	rapido: "Rápido",
	qualidade: "Qualidade",
	economico: "Econômico",
	local: "Local",
	privado: "Privado",
	manual: "Manual",
} as const;

/** Ordem padrão de critérios por perfil (índice 0 = maior prioridade). */
export const PROFILE_CRITERIA_ORDER: Readonly<Record<RouterProfile, readonly CriterionId[]>> = {
	rapido: ["latency", "availability", "capabilities", "contextWindow", "costQuota", "historicalQuality", "localPrivacy", "userBudget"],
	qualidade: ["historicalQuality", "capabilities", "contextWindow", "availability", "latency", "costQuota", "localPrivacy", "userBudget"],
	economico: ["costQuota", "availability", "capabilities", "contextWindow", "latency", "historicalQuality", "localPrivacy", "userBudget"],
	local: ["localPrivacy", "capabilities", "availability", "contextWindow", "latency", "costQuota", "historicalQuality", "userBudget"],
	privado: ["localPrivacy", "availability", "capabilities", "contextWindow", "latency", "costQuota", "historicalQuality", "userBudget"],
	manual: ["userBudget", "capabilities", "availability", "contextWindow", "latency", "costQuota", "historicalQuality", "localPrivacy"],
} as const;

// ============================================================================
// Entrada / saída do despachante
// ============================================================================

/** Métricas observadas opcionalmente pelo runtime (nunca inventadas). */
export const ObservedMetricsSchema = z
	.object({
		/** Tokens por segundo observados para este provider/modelo. */
		tps: z.number().positive().optional(),
		/** Latência média do primeiro token em ms. */
		ttftMs: z.number().nonnegative().optional(),
		/** Taxa de erro observada (0 a 1). */
		errorRate: z.number().min(0).max(1).optional(),
		/** Qualidade histórica auto-avaliada (0 a 1). */
		qualityScore: z.number().min(0).max(1).optional(),
	})
	.strict();

export type ObservedMetrics = z.infer<typeof ObservedMetricsSchema>;

export const RouterInputSchema = z
	.object({
		/** Modelos do catálogo (get_available_models / get_providers). */
		candidates: z.array(z.custom<ModelInfo>((val) => val != null && typeof val === "object")).default([]),
		/** Provedores com estado de auth. */
		providers: z.array(z.custom<ProviderInfo>((val) => val != null && typeof val === "object")).default([]),
		/** Perfil de escolha ativo. */
		profile: RouterProfileSchema.default("qualidade"),
		/** Sobrescreve a ordem de critérios do perfil. */
		criteriaOrder: z.array(CriterionIdSchema).optional(),
		/** Capacidades que o modelo escolhido deve ter (ex: "image", "search"). */
		requiredCapabilities: z.array(z.string().min(1)).default([]),
		/** Janela de contexto mínima requerida (tokens). */
		minContextWindow: z.number().nonnegative().optional(),
		/** Nível de raciocínio mínimo desejado. */
		minThinkingLevel: z.custom<ThinkingLevel>((val) => typeof val === "string").optional(),
		/** Orçamento do usuário (valores do usuário, nunca inventados). */
		userBudget: z
			.object({
				monthly: z.number().nonnegative().optional(),
				currency: z.string().min(1).max(10).default("BRL"),
			})
			.optional(),
		/** Métricas observadas por provider/modelo (chave: "provider/id"). */
		observedMetrics: z.record(z.string(), ObservedMetricsSchema).default({}),
		/** Modelos que o usuário explicitamente não quer considerar. */
		blockedModelIds: z.array(z.string().min(1)).default([]),
	})
	.strict();

export type RouterInput = z.infer<typeof RouterInputSchema>;

/** Razão legível para um ajuste de pontuação. */
export const ScoreReasonSchema = z.object({
	criterion: CriterionIdSchema,
	/** "favorável" | "desfavorável" | "neutro" | "desconhecido". */
	direction: z.enum(["favorável", "desfavorável", "neutro", "desconhecido"]),
	message: z.string().min(1),
});

export type ScoreReason = z.infer<typeof ScoreReasonSchema>;

export const RankedModelSchema = z.object({
	/** Modelo candidato. */
	model: z.custom<ModelInfo>((val) => val != null && typeof val === "object"),
	/** Provedor do modelo (pode estar ausente). */
	provider: z.custom<ProviderInfo>((val) => val != null && typeof val === "object").optional(),
	/** Pontuação final (0 a 100; maior = melhor). */
	score: z.number().min(0).max(100),
	/** Justificativas por critério, em ordem de prioridade do perfil. */
	reasons: z.array(ScoreReasonSchema),
	/** Por que o modelo foi excluído (vazio quando elegível). */
	skipReasons: z.array(z.string().min(1)).default([]),
	/** Modelo selecionado pelo despachante (apenas um na lista). */
	selected: z.boolean().default(false),
});

export type RankedModel = z.infer<typeof RankedModelSchema>;

export const RouterOutputSchema = z.object({
	profile: RouterProfileSchema,
	criteriaOrder: z.array(CriterionIdSchema),
	ranked: z.array(RankedModelSchema),
	/** Modelo escolhido (topo da lista elegível), ou null quando não há elegível. */
	selected: z.custom<ModelInfo>((val) => val != null && typeof val === "object").nullable(),
});

export type RouterOutput = z.infer<typeof RouterOutputSchema>;

// ============================================================================
// Despachante
// ============================================================================

/** Peso máximo atribuído a um único critério na pontuação final. */
const CRITERION_MAX_POINTS = 25;

/** Pontuação usada quando um dado é desconhecido: neutra, sem favorecer nem punir. */
const UNKNOWN_SCORE = 12.5;

function modelKey(model: ModelInfo): string {
	return `${model.provider}/${model.id}`;
}

function hasCapability(model: ModelInfo, capability: string): boolean {
	return Array.isArray(model.input) && model.input.includes(capability);
}

function formatUnknown(label: string): string {
	return `${label}: desconhecido`;
}

/** Pontua um único critério para um modelo, devolvendo pontos (0..max) e razões. */
function scoreCriterion(
	criterion: CriterionId,
	model: ModelInfo,
	provider: ProviderInfo | undefined,
	input: RouterInput,
): { points: number; reasons: ScoreReason[] } {
	const reasons: ScoreReason[] = [];
	const key = modelKey(model);
	const observed = input.observedMetrics[key];
	const max = CRITERION_MAX_POINTS;

	switch (criterion) {
		case "capabilities": {
			if (input.requiredCapabilities.length === 0) {
				reasons.push({ criterion, direction: "neutro", message: "sem capacidades obrigatórias definidas" });
				return { points: max, reasons };
			}
			const missing = input.requiredCapabilities.filter(c => !hasCapability(model, c));
			if (missing.length === 0) {
				reasons.push({ criterion, direction: "favorável", message: "atende todas as capacidades exigidas" });
				return { points: max, reasons };
			}
			reasons.push({ criterion, direction: "desfavorável", message: `capacidades ausentes: ${missing.join(", ")}` });
			return { points: 0, reasons };
		}
		case "availability": {
			if (!provider) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("provedor") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			if (provider.disabled) {
				reasons.push({ criterion, direction: "desfavorável", message: "provedor desabilitado" });
				return { points: 0, reasons };
			}
			if (!provider.authenticated && !provider.loginAvailable && !provider.apiKeyLogin) {
				reasons.push({ criterion, direction: "desfavorável", message: "sem credencial nem login disponível" });
				return { points: 0, reasons };
			}
			if (provider.authenticated) {
				reasons.push({ criterion, direction: "favorável", message: "provedor autenticado" });
				return { points: max, reasons };
			}
			reasons.push({ criterion, direction: "neutro", message: "login disponível, mas não autenticado" });
			return { points: max / 2, reasons };
		}
		case "contextWindow": {
			const cw = model.contextWindow ?? null;
			if (cw == null) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("janela de contexto") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			if (input.minContextWindow != null && cw < input.minContextWindow) {
				reasons.push({ criterion, direction: "desfavorável", message: `janela ${cw} abaixo do mínimo ${input.minContextWindow}` });
				return { points: 0, reasons };
			}
			reasons.push({ criterion, direction: "favorável", message: `janela de ${cw} tokens` });
			return { points: max, reasons };
		}
		case "historicalQuality": {
			const q = observed?.qualityScore;
			if (q == null) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("qualidade histórica") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			reasons.push({ criterion, direction: q >= 0.7 ? "favorável" : q >= 0.4 ? "neutro" : "desfavorável", message: `qualidade observada ${(q * 100).toFixed(0)}%` });
			return { points: q * max, reasons };
		}
		case "latency": {
			const ttft = observed?.ttftMs;
			const tps = observed?.tps;
			if (ttft == null && tps == null) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("latência observada") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			const parts: string[] = [];
			let points = 0;
			let n = 0;
			if (ttft != null) {
				parts.push(`TTFT ${ttft} ms`);
				points += ttft <= 500 ? max : ttft <= 1500 ? max * 0.6 : max * 0.3;
				n += 1;
			}
			if (tps != null) {
				parts.push(`${tps.toFixed(1)} tok/s`);
				points += tps >= 50 ? max : tps >= 20 ? max * 0.6 : max * 0.3;
				n += 1;
			}
			reasons.push({ criterion, direction: "favorável", message: parts.join(", ") });
			return { points: points / n, reasons };
		}
		case "costQuota": {
			const cost = model.cost;
			if (!cost || (cost.input == null && cost.output == null && cost.cacheRead == null && cost.cacheWrite == null)) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("custo/quota") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			reasons.push({ criterion, direction: "neutro", message: "taxa de preço publicada" });
			return { points: max * 0.5, reasons };
		}
		case "localPrivacy": {
			const baseUrl = provider?.baseUrl ?? "";
			const isLocalUrl = baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1");
			const isLocalId = provider ? provider.id === "local" || provider.id === "ollama" || provider.id === "llama.cpp" : false;
			if (isLocalId || isLocalUrl) {
				reasons.push({ criterion, direction: "favorável", message: "provedor local/privado" });
				return { points: max, reasons };
			}
			if (provider) {
				reasons.push({ criterion, direction: "desfavorável", message: "provedor remoto" });
				return { points: max * 0.2, reasons };
			}
			reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("local/privacidade") });
			return { points: UNKNOWN_SCORE, reasons };
		}
		case "userBudget": {
			if (!input.userBudget) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("orçamento do usuário") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			const cost = model.cost;
			if (!cost || cost.output == null) {
				reasons.push({ criterion, direction: "desconhecido", message: formatUnknown("custo para orçamento") });
				return { points: UNKNOWN_SCORE, reasons };
			}
			reasons.push({ criterion, direction: "neutro", message: "custo publicado; usuário avalia contra orçamento" });
			return { points: max * 0.5, reasons };
		}
	}
}

function isBlocked(model: ModelInfo, blocked: readonly string[]): boolean {
	return blocked.includes(model.id) || blocked.includes(modelKey(model));
}

/** Executa o despacho e devolve a lista rankeada + modelo selecionado. */
export function routeModels(input: RouterInput): RouterOutput {
	const parsed = RouterInputSchema.parse(input);
	const { profile, criteriaOrder, requiredCapabilities, minContextWindow, blockedModelIds } = parsed;
	const order = criteriaOrder ?? PROFILE_CRITERIA_ORDER[profile];
	const providersById = new Map(parsed.providers.map(p => [p.id, p]));

	const ranked: RankedModel[] = parsed.candidates.map(model => {
		if (isBlocked(model, blockedModelIds)) {
			return {
				model,
				provider: providersById.get(model.provider),
				score: 0,
				reasons: [],
				skipReasons: ["modelo bloqueado pelo usuário"],
				selected: false,
			};
		}

		const provider = providersById.get(model.provider);
		const criterionResults = order.map(criterion => scoreCriterion(criterion, model, provider, parsed));
		const points = criterionResults.reduce((sum, r) => sum + r.points, 0);
		const maxPoints = order.length * CRITERION_MAX_POINTS;
		const score = Math.min(100, Math.max(0, Math.round((points / maxPoints) * 100)));

		const reasons = criterionResults.flatMap(r => r.reasons);
		// Aplica requisitos rígidos como skip independente da pontuação.
		const skipReasons: string[] = [];
		if (requiredCapabilities.length > 0) {
			const missing = requiredCapabilities.filter(c => !hasCapability(model, c));
			if (missing.length > 0) skipReasons.push(`capacidades ausentes: ${missing.join(", ")}`);
		}
		if (minContextWindow != null) {
			const cw = model.contextWindow ?? null;
			if (cw == null || cw < minContextWindow) {
				skipReasons.push(`janela de contexto insuficiente (${cw == null ? "desconhecida" : cw} < ${minContextWindow})`);
			}
		}

		return {
			model,
			provider,
			score,
			reasons,
			skipReasons,
			selected: false,
		};
	});

	// Elegíveis primeiro (sem skipReasons), depois por score desc, depois por id.
	const eligible = ranked.filter(r => r.skipReasons.length === 0);
	const ineligible = ranked.filter(r => r.skipReasons.length > 0);
	eligible.sort((a, b) => b.score - a.score || a.model.id.localeCompare(b.model.id));
	ineligible.sort((a, b) => b.score - a.score || a.model.id.localeCompare(b.model.id));

	const sorted = [...eligible, ...ineligible];
	const defaultOrder: ("contextWindow" | "capabilities" | "availability" | "historicalQuality" | "latency" | "costQuota" | "localPrivacy" | "userBudget")[] = ["contextWindow", "capabilities", "availability", "historicalQuality", "latency", "costQuota", "localPrivacy", "userBudget"];
	sorted.forEach((r, i) => {
		r.selected = i === 0 && r.skipReasons.length === 0;
	});

	const selected = sorted.find(r => r.selected)?.model ?? null;

	const output: RouterOutput = {
		profile,
		criteriaOrder: defaultOrder,
		ranked: sorted,
		selected,
	};

	return RouterOutputSchema.parse(output);
}

// ============================================================================
// Validadores exportados
// ============================================================================

export function validateRouterInput(data: unknown): RouterInput {
	return RouterInputSchema.parse(data);
}

export function validateRouterOutput(data: unknown): RouterOutput {
	return RouterOutputSchema.parse(data);
}
