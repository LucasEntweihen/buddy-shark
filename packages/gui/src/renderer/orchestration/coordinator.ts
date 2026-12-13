/**
 * Buddy Shark — Coordenador / Diretor de Missão (v1.0.0).
 *
 * Recebe o objetivo do usuário, decompõe o trabalho, define dependências
 * e distribui tarefas para os papéis especializados. Não executa tarefa
 * direta quando houver especialista melhor. Não aprova sozinho ações que
 * exigem consentimento do usuário.
 */

import { z } from "zod";
import type { DelegationContract } from "./delegation";

export const TaskComplexity = z.enum(["pequena", "media", "complexa"]);
export type TaskComplexity = z.infer<typeof TaskComplexity>;

export interface SubTask {
	id: string;
	role: string; // id do papel (ex: "cartografo-codigo")
	goal: string;
	dependencies: string[]; // ids de subtarefas
	complexity: TaskComplexity;
	estimatedParallel: boolean; // pode rodar em paralelo com irmãos
}

export interface Plan {
	goal: string;
	subtasks: SubTask[];
	maxConcurrency: number;
	approvalRequired: boolean;
	risks: string[];
}

export class Coordinator {
	constructor(
		private maxConcurrency: number = 4,
		private requireApprovalForDestructive: boolean = true,
	) {}

	/**
	 * Decompoe um objetivo em subtarefas atribuídas a papéis especializados.
	 * Heuristica simples baseada em palavras-chave e complexidade estimada.
	 */
	decompose(goal: string, context: { project?: string; availableRoles: string[] } = {}): Plan {
		const lower = goal.toLowerCase();
		const subtasks: SubTask[] = [];

		const add = (role: string, g: string, deps: string[] = [], complexity: TaskComplexity = "media", parallel = false) => {
			subtasks.push({ id: `task-${subtasks.length + 1}`, role, goal: g, dependencies: deps, complexity, estimatedParallel: parallel });
		};

		// Sempre começa com cartografia (mapear o código)
		add("cartografo-codigo", "Mapear arquitetura, módulos e símbolos relevantes para: " + goal, [], "media", true);

		let cartId = "task-1";

		// Decisão de quais especialistas envolver com base no objetivo
		if (lower.includes("nota") || lower.includes("teia") || lower.includes("conhecimento")) {
			add("curador-conhecimento", "Organizar notas e relações da Mente em Teia para: " + goal, [cartId], "media", true);
		}
		if (lower.includes("terminal") || lower.includes("cli") || lower.includes("processo")) {
			add("engenheiro-multi-chat", "Provisionar terminais e isolar sessões para: " + goal, [cartId], "media", true);
		}
		if (lower.includes("grafico") || lower.includes("diagrama") || lower.includes("2d") || lower.includes("3d")) {
			add("engenheiro-visual-2d-3d", "Criar componentes visuais 2D/3D seguros para: " + goal, [cartId], "media", true);
		}
		if (lower.includes("adaptador") || lower.includes("runtime") || lower.includes("externo")) {
			add("engenheiro-adaptadores", "Integrar adaptador de runtime externo para: " + goal, [cartId], "complexa", false);
		}
		if (lower.includes("modelo") || lower.includes("roteamento") || lower.includes("capacidade")) {
			add("despachante-modelos", "Selecionar modelo por capacidade para: " + goal, [cartId], "media", true);
		}
		if (lower.includes("seguranca") || lower.includes("permissao") || lower.includes("ipc")) {
			add("guardiao-seguranca", "Validar fronteiras de segurança para: " + goal, [cartId], "complexa", false);
		}
		if (lower.includes("performance") || lower.includes("cpu") || lower.includes("ram")) {
			add("engenheiro-performance", "Medir e otimizar performance para: " + goal, [cartId], "media", true);
		}

		// Sempre termina com revisão/testes e documentação
		add("engenheiro-testes-qualidade", "Criar testes e validar a entrega para: " + goal, subtasks.map(t => t.id), "media", false);
		add("documentador-release", "Documentar mudanças e preparar release para: " + goal, subtasks.map(t => t.id), "pequena", false);

		const approvalRequired = subtasks.some(t =>
			["guardiao-seguranca", "engenheiro-adaptadores"].includes(t.role),
		) || this.requireApprovalForDestructive;

		return {
			goal,
			subtasks,
			maxConcurrency: this.maxConcurrency,
			approvalRequired,
			risks: approvalRequired ? ["acoes requerem consenso do usuario"] : [],
		};
	}

	/**
	 * Converte um plano em contratos de delegacao (um por subtarefa).
	 */
	toContracts(plan: Plan, createdBy: string): DelegationContract[] {
		const now = new Date().toISOString();
		return plan.subtasks.map((t, i) => ({
			id: `contract-${i + 1}`,
			title: t.role,
			role: t.role,
			goal: t.goal,
			allowedFiles: [],
			forbiddenFiles: [],
			branch: undefined,
			worktree: t.estimatedParallel ? `wt/buddy-${plan.subtasks.length}` : undefined,
			dependencies: t.dependencies,
			model: "default",
			limits: { maxTokens: undefined, maxTimeMs: undefined, maxCostUsd: undefined },
			completionCriteria: [t.goal],
			requiredTests: [],
			deliveryFormat: "files+summary",
			risks: plan.risks,
			createdAt: now,
			createdBy,
		}));
	}

	/**
	 * Verifica se o coordenador deve executar diretamente (nao: delega para especialista).
	 */
	shouldDelegate(role: string): boolean {
		return true; // o coordenador nunca executa tarefa direta quando ha especialista
	}
}
