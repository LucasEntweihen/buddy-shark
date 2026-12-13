/**
 * Buddy Shark — Contrato de delegação de tarefas (v1.0.0).
 *
 * Define o contrato mínimo entre orquestrador e worker para cada papel
 * lógico dos 16 agentes especializados. Não é um processo permanente:
 * cada worker executa uma tarefa delimitada e entrega um resumo estruturado.
 * Validado em ambas as fronteiras com zod.
 */

import { z } from "zod";

// ============================================================================
// Versão do contrato
// ============================================================================

export const DELEGATION_CONTRACT_VERSION = 1;

// ============================================================================
// Contrato de delegação (entrada do worker)
// ============================================================================

export const DelegationContractSchema = z.object({
	id: z.string().uuid(),
	title: z.string().min(1).max(200),
	role: z.string().min(1).max(100),
	// Objetivo verificável: resultado concreto e mensurável da tarefa.
	goal: z.string().min(1).max(5000),
	// Arquivos que o worker tem permissão de ler/editar.
	allowedFiles: z.array(z.string().min(1)).default([]),
	// Arquivos que o worker NÃO deve tocar.
	forbiddenFiles: z.array(z.string().min(1)).default([]),
	// Branch ou worktree onde o worker deve atuar.
	branch: z.string().min(1).optional(),
	worktree: z.string().optional(),
	// Dependências necessárias para execução.
	dependencies: z.array(z.string().min(1)).default([]),
	// Modelo escolhido para o worker executar a tarefa.
	model: z.string().min(1),
	// Limites de execução.
	limits: z.object({
		maxTokens: z.number().int().positive().optional(),
		maxTimeMs: z.number().int().positive().optional(),
		maxCostUsd: z.number().positive().optional(),
	}),
	// Critérios que definem conclusão bem-sucedida.
	completionCriteria: z.array(z.string().min(1)).default([]),
	// Testes que devem passar para considerar entregue.
	requiredTests: z.array(z.string().min(1)).default([]),
	// Formato esperado da entrega (ex: "diff", "patch", "arquivos+resumo").
	deliveryFormat: z.enum(["diff", "patch", "files+summary", "summary-only"]).default("files+summary"),
	// Riscos identificados antecipadamente.
	risks: z.array(z.string().min(1)).default([]),
	createdAt: z.string().datetime(),
	createdBy: z.string().min(1),
});

export type DelegationContract = z.infer<typeof DelegationContractSchema>;

// ============================================================================
// Entrega padrão do worker (saída da execução)
// ============================================================================

export const WorkerDeliverySchema = z.object({
	delegationId: z.string().uuid(),
	status: z.enum(["completed", "partial", "blocked", "error"]),
	// Resumo do que foi feito.
	summary: z.string().min(1),
	// Arquivos alterados/criados com caminhos absolutos.
	changedFiles: z.array(z.string()).default([]),
	// Testes executados e resultados.
	tests: z
		.array(
			z.object({
				name: z.string().min(1),
				passed: z.boolean(),
				output: z.string().optional(),
			})
		)
		.default([]),
	// Evidências de execução (logs, capturas, links, artefatos).
	evidence: z.array(z.string()).default([]),
	// Riscos encontrados ou remanescentes.
	risks: z.array(z.string()).default([]),
	// Próximos passos recomendados.
	nextSteps: z.array(z.string().min(1)).default([]),
	finishedAt: z.string().datetime(),
});

export type WorkerDelivery = z.infer<typeof WorkerDeliverySchema>;

// ============================================================================
// Validadores exportados
// ============================================================================

export function validateDelegationContract(data: unknown): DelegationContract {
	return DelegationContractSchema.parse(data);
}

export function validateWorkerDelivery(data: unknown): WorkerDelivery {
	return WorkerDeliverySchema.parse(data);
}
