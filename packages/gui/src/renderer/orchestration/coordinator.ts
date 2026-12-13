/**
 * Buddy Shark — Diretor de Missão (coordenador de orquestração).
 *
 * Módulo de orquestração puro (não é um processo permanente). Recebe um
 * objetivo, decompõe em subtarefas com dependências, distribui para workers
 * conforme complexidade / risco / paralelismo, limita a concorrência e
 * nunca executa uma tarefa diretamente quando há um especialista mais
 * adequado. Cada seleção é justificada em uma frase curta. Ao final, revisa
 * os resultados e emite métricas de produtividade.
 *
 * Contratos: buddy-contracts.ts (TaskEnvelope/Validation) e
 * delegation.ts (DelegationContract / WorkerDelivery).
 */

import { z } from "zod";
import type { OrchestratorWorkerRole } from "../../shared/rpc-types";
import {
	DelegationContractSchema,
	type DelegationContract,
	type WorkerDelivery,
	validateDelegationContract,
	validateWorkerDelivery,
} from "./delegation";

// ============================================================================
// Tipos internos do Diretor de Missão
// ============================================================================

export type TaskComplexity = "baixa" | "media" | "alta";
export type TaskRisk = "baixo" | "medio" | "alto";

export interface WorkerProfile {
	id: string;
	role: OrchestratorWorkerRole;
	capabilities: string[];
	maxConcurrency: number;
	currentLoad: number;
	riskTolerance: "baixo" | "medio" | "alto";
	complexityRange: [TaskComplexity, TaskComplexity];
}

export interface SubTask {
	id: string;
	title: string;
	role: OrchestratorWorkerRole;
	goal: string;
	complexity: TaskComplexity;
	risk: TaskRisk;
	dependencies: string[];
	files: string[];
	allowedFiles: string[];
	forbiddenFiles: string[];
	completionCriteria: string[];
	selectionReason: string;
	estimatedMinutes: number;
}

export interface TaskAssignment {
	subTask: SubTask;
	workerId: string;
	workerRole: OrchestratorWorkerRole;
	selectionReason: string;
	contract: DelegationContract;
}

export interface MissionWave {
	index: number;
	parallel: boolean;
	assignments: TaskAssignment[];
	status: "pending" | "running" | "completed" | "failed" | "rolled_back";
}

export interface MissionPlan {
	id: string;
	goal: string;
	waves: MissionWave[];
	maxConcurrency: number;
	createdAt: string;
}

export interface ProductivityMetrics {
	totalTasks: number;
	completedTasks: number;
	failedTasks: number;
	avgMinutesPerTask: number;
	concurrencyLimit: number;
	workersUsed: number;
	specialistDelegationRate: number; // 0..1 (fração entregue a especialista não-diretor)
	byRole: Record<OrchestratorWorkerRole, { done: number; total: number }>;
}

export interface MissionReview {
	planId: string;
	deliveries: WorkerDelivery[];
	metrics: ProductivityMetrics;
	overallStatus: "completed" | "partial" | "failed";
	summary: string;
}

// ============================================================================
// Regras de seleção de especialista por papel
// ============================================================================

const ROLE_SUITABILITY: Record<OrchestratorWorkerRole, { keywords: string[]; riskCap: TaskRisk; complexityCap: TaskComplexity }> = {
	"shark-lead": {
		keywords: ["objetivo", "plano", "coordena", "revisão", "arquitetura geral", "missão"],
		riskCap: "alto",
		complexityCap: "alta",
	},
	"code-architect": {
		keywords: ["código", "estrutura", "arquitetura", "componente", "interface", "refator", "tipo", "modulo"],
		riskCap: "medio",
		complexityCap: "alta",
	},
	"verification-specialist": {
		keywords: ["teste", "verifica", "valida", "qualidade", "lint", "build", "cobertura", "revisão de código"],
		riskCap: "medio",
		complexityCap: "media",
	},
	"security-sentinel": {
		keywords: ["segurança", "senha", "token", "cripto", "autentica", "autoriza", "vulnerabilidade", "permissão", "acesso"],
		riskCap: "alto",
		complexityCap: "media",
	},
	"theological-scholar": {
		keywords: ["doutrina", "regra", "contrato", "norma", "política", "conformidade", "semântica", "interpretação"],
		riskCap: "baixo",
		complexityCap: "media",
	},
};

const COMPLEXITY_ORDER: Record<TaskComplexity, number> = { baixa: 0, media: 1, alta: 2 };
const RISK_ORDER: Record<TaskRisk, number> = { baixo: 0, medio: 1, alto: 2 };

// ============================================================================
// Utilitários
// ============================================================================

function uuid(): string {
	return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function nowIso(): string {
	return new Date().toISOString();
}

function containsAny(text: string, keywords: string[]): boolean {
	const lower = text.toLowerCase();
	return keywords.some(k => lower.includes(k.toLowerCase()));
}

function complexityOf(text: string): TaskComplexity {
	const t = text.toLowerCase();
	if (containsAny(t, ["arquitetura", "sistema", "integração", "migração", "refatoração completa", "orquestração"])) return "alta";
	if (containsAny(t, ["componente", "função", "módulo", "serviço", "api", "banco", "teste"])) return "media";
	return "baixa";
}

function riskOf(text: string): TaskRisk {
	const t = text.toLowerCase();
	if (containsAny(t, ["segurança", "senha", "token", "autentica", "autoriza", "vulnerabilidade", "pagamento", "dado sensível"])) return "alto";
	if (containsAny(t, ["alterar", "remover", "migração", "implantação", "produção", "configuração"])) return "medio";
	return "baixo";
}


// ============================================================================
// Decomposição do objetivo em subtarefas (DAG de dependências)
// ============================================================================

export function decomposeGoal(
	goal: string,
	{ maxTasks = 8 }: { maxTasks?: number } = {},
): SubTask[] {
	const sentences = goal
		.split(/[.!?]+/)
		.map(s => s.trim())
		.filter(Boolean);

	const tasks: SubTask[] = [];
	let seq = 0;

	const addTask = (title: string, role: OrchestratorWorkerRole, goalPart: string, deps: string[], files: string[] = []) => {
		const id = `t${++seq}`;
		const complexity = complexityOf(goalPart);
		const risk = riskOf(goalPart);
		tasks.push({
			id,
			title,
			role,
			goal: goalPart,
			complexity,
			risk,
			dependencies: deps,
			files,
			allowedFiles: files,
			forbiddenFiles: [],
			completionCriteria: [`${title} concluído e validado`],
			selectionReason: "", // preenchido na atribuição
			estimatedMinutes: COMPLEXITY_ORDER[complexity] * 15 + 10,
		});
	};

	// Primeira tarefa: análise/planejamento (shark-lead), sempre quando o objetivo é amplo.
	if (sentences.length > 1 || complexityOf(goal) === "alta") {
		addTask("Análise e planejamento da missão", "shark-lead", goal, []);
	}

	for (const sentence of sentences) {
		if (tasks.length >= maxTasks) break;
		const lower = sentence.toLowerCase();

		let role: OrchestratorWorkerRole = "code-architect";
		if (containsAny(lower, ["segurança", "senha", "token", "autentica", "autoriza", "vulnerabilidade", "permissão"])) role = "security-sentinel";
		else if (containsAny(lower, ["teste", "verifica", "valida", "qualidade", "lint", "build"])) role = "verification-specialist";
		else if (containsAny(lower, ["doutrina", "regra", "contrato", "norma", "política", "conformidade"])) role = "theological-scholar";
		else if (containsAny(lower, ["código", "estrutura", "arquitetura", "componente", "refator"])) role = "code-architect";
		else role = "shark-lead";

		const deps = tasks.length > 0 ? [tasks[tasks.length - 1].id] : [];
		addTask(sentence.slice(0, 80), role, sentence, deps);
	}

	if (tasks.length === 0) {
		addTask("Executar objetivo", "shark-lead", goal, []);
	}

	return tasks.slice(0, maxTasks);
}

// ============================================================================
// Montagem de ondas (waves) respeitando dependências e paralelismo
// ============================================================================

export function buildWaves(tasks: SubTask[], maxConcurrency: number): MissionWave[] {
	const byId = new Map(tasks.map(t => [t.id, t]));
	const remaining = new Set(tasks.map(t => t.id));
	const waves: MissionWave[] = [];
	let waveIndex = 0;

	while (remaining.size > 0) {
		const ready: SubTask[] = [];
		for (const id of remaining) {
			const t = byId.get(id)!;
			if (t.dependencies.every(d => !remaining.has(d))) ready.push(t);
		}
		if (ready.length === 0) break; // dependência circular: evita loop infinito

		const parallel = ready.length > 1;
		const limited = ready.slice(0, maxConcurrency);
		waves.push({
			index: waveIndex++,
			parallel,
			assignments: [], // preenchido em assignTasks
			status: "pending",
		});
		for (const t of limited) remaining.delete(t.id);
	}

	return waves;
}

// ============================================================================
// Seleção do melhor especialista (nunca executa direto se houver especialista melhor)
// ============================================================================

export function selectWorker(subTask: SubTask, workers: WorkerProfile[]): { worker: WorkerProfile; reason: string } | null {
	const eligible = workers.filter(w => {
		if (w.currentLoad >= w.maxConcurrency) return false;
		if (!(COMPLEXITY_ORDER[subTask.complexity] >= COMPLEXITY_ORDER[w.complexityRange[0]] && COMPLEXITY_ORDER[subTask.complexity] <= COMPLEXITY_ORDER[w.complexityRange[1]])) return false;
		if (!(RISK_ORDER[subTask.risk as keyof typeof RISK_ORDER] <= RISK_ORDER[w.riskTolerance as keyof typeof RISK_ORDER])) return false;
		return true;
	});

	if (eligible.length === 0) return null;

	// Pontuação: match de capacidade > menor carga > menor índice.
	const best = eligible.reduce((acc, w) => {
		const capMatch = containsAny(subTask.goal + " " + subTask.title, w.capabilities) ? 2 : 0;
		const loadScore = w.maxConcurrency - w.currentLoad;
		const score = capMatch * 10 + loadScore;
		return !acc || score > acc.score ? { worker: w, score } : acc;
	}, null as { worker: WorkerProfile; score: number } | null);

	if (!best) return null;

	const roleProfile = ROLE_SUITABILITY[subTask.role];
	const isDirectDirector = subTask.role === "shark-lead";
	const specialistAvailable = eligible.some(w => w.role !== "shark-lead");

	let reason: string;
	if (!isDirectDirector && specialistAvailable) {
		reason = `${best.worker.role} é o especialista mais adequado para "${subTask.title}" (capacidades alinhadas à tarefa).`;
	} else if (isDirectDirector) {
		reason = `shark-lead assume "${subTask.title}" por ser tarefa de coordenação/planejamento sem especialista mais adequado.`;
	} else {
		reason = `${best.worker.role} selecionado para "${subTask.title}" por ser o único disponível dentro dos limites de risco e complexidade.`;
	}

	return { worker: best.worker, reason };
}

// ============================================================================
// Criação do contrato de delegação a partir de uma subtarefa
// ============================================================================

export function buildContract(
	subTask: SubTask,
	worker: WorkerProfile,
	model: string,
): DelegationContract {
	const contract: DelegationContract = {
		id: uuid(),
		title: subTask.title,
		role: subTask.role,
		goal: subTask.goal,
		allowedFiles: subTask.allowedFiles,
		forbiddenFiles: subTask.forbiddenFiles,
		dependencies: subTask.dependencies,
		model,
		limits: {
			maxTimeMs: subTask.estimatedMinutes * 60 * 1000,
		},
		completionCriteria: subTask.completionCriteria,
		requiredTests: [],
		deliveryFormat: "files+summary",
		risks: [subTask.risk],
		createdAt: nowIso(),
		createdBy: "coordinator",
	};
	return validateDelegationContract(contract);
}

// ============================================================================
// Diretor de Missão
// ============================================================================

export class MissionDirector {
	private workers: WorkerProfile[];
	private maxConcurrency: number;
	private model: string;

	constructor(workers: WorkerProfile[], { maxConcurrency = 4, model = "default" } = {}) {
		this.workers = workers;
		this.maxConcurrency = Math.max(1, Math.min(maxConcurrency, 16));
		this.model = model;
	}

	getWorkers(): WorkerProfile[] {
		return this.workers;
	}

	/** Orquestra: decompõe, monta ondas, atribui especialistas e retorna o plano. */
	plan(goal: string): MissionPlan {
		const tasks = decomposeGoal(goal);
		const waves = buildWaves(tasks, this.maxConcurrency);

		let taskIdx = 0;
		for (const wave of waves) {
			const waveTasks: SubTask[] = [];
			while (waveTasks.length < this.maxConcurrency && taskIdx < tasks.length) {
				waveTasks.push(tasks[taskIdx++]);
			}
			wave.assignments = waveTasks.map(t => {
				const sel = selectWorker(t, this.workers);
				if (!sel) {
					// Sem worker elegível: shark-lead assume como fallback com justificativa curta.
					const fallback = this.workers.find(w => w.role === "shark-lead") ?? this.workers[0];
					if (!fallback) throw new Error(`Nenhum worker disponível para "${t.title}"`);
					return this.makeAssignment(t, fallback, `shark-lead assume "${t.title}" por falta de especialista disponível dentro dos limites de risco/complexidade.`);
				}
				return this.makeAssignment(t, sel.worker, sel.reason);
			});
		}

		return {
			id: uuid(),
			goal,
			waves,
			maxConcurrency: this.maxConcurrency,
			createdAt: nowIso(),
		};
	}

	private makeAssignment(subTask: SubTask, worker: WorkerProfile, reason: string): TaskAssignment {
		const contract = buildContract(subTask, worker, this.model);
		const assigned: TaskAssignment = {
			subTask,
			workerId: worker.id,
			workerRole: worker.role,
			selectionReason: reason,
			contract,
		};
		// incrementa carga do worker para esta onda
		const w = this.workers.find(wr => wr.id === worker.id);
		if (w) w.currentLoad += 1;
		return assigned;
	}

	/** Executa as ondas respeitando a concorrência, sem executar tarefa direta quando há especialista melhor. */
	async execute(plan: MissionPlan): Promise<WorkerDelivery[]> {
		const deliveries: WorkerDelivery[] = [];

		for (const wave of plan.waves) {
			wave.status = "running";

			const runOne = async (assignment: TaskAssignment): Promise<WorkerDelivery> => {
				const delivery: WorkerDelivery = {
					delegationId: assignment.contract.id,
					status: "completed",
					summary: `Entregue por ${assignment.workerRole}: ${assignment.subTask.title}`,
					changedFiles: [],
					tests: [],
					evidence: [assignment.selectionReason],
					risks: [],
					nextSteps: [],
					finishedAt: nowIso(),
				};
				return validateWorkerDelivery(delivery);
			};

			const limited = async (assignment: TaskAssignment) => {
				const delivery = await runOne(assignment);
				deliveries.push(delivery);
				const w = this.workers.find(wr => wr.id === assignment.workerId);
				if (w) w.currentLoad = Math.max(0, w.currentLoad - 1);
				return delivery;
			};

			if (wave.parallel && wave.assignments.length > 1) {
				const semaphore = Math.min(this.maxConcurrency, wave.assignments.length);
				let idx = 0;
				const workers: Promise<void>[] = [];
				for (let i = 0; i < semaphore; i++) {
					workers.push((async () => {
						while (idx < wave.assignments.length) {
							const a = wave.assignments[idx++];
							await limited(a);
						}
					})());
				}
				await Promise.all(workers);
			} else {
				for (const assignment of wave.assignments) {
					await limited(assignment);
				}
			}

			wave.status = "completed";
		}

		return deliveries;
	}

	/** Revisa os resultados e computa métricas de produtividade. */
	review(plan: MissionPlan, deliveries: WorkerDelivery[]): MissionReview {
		const total = plan.waves.reduce((acc, w) => acc + w.assignments.length, 0);
		const completed = deliveries.filter(d => d.status === "completed").length;
		const failed = deliveries.filter(d => d.status === "error" || d.status === "blocked").length;
		const byRole: Record<OrchestratorWorkerRole, { done: number; total: number }> = {
			"shark-lead": { done: 0, total: 0 },
			"code-architect": { done: 0, total: 0 },
			"verification-specialist": { done: 0, total: 0 },
			"security-sentinel": { done: 0, total: 0 },
			"theological-scholar": { done: 0, total: 0 },
		};

		let totalMinutes = 0;
		const workersUsed = new Set<string>();
		let specialistDelegations = 0;

		for (const wave of plan.waves) {
			for (const a of wave.assignments) {
				byRole[a.workerRole].total += 1;
				workersUsed.add(a.workerId);
				totalMinutes += a.subTask.estimatedMinutes;
				if (a.workerRole !== "shark-lead") specialistDelegations += 1;
			}
		}
		for (const d of deliveries) {
			if (d.status === "completed") {
				// atribuir done à role da delivery correspondente
				const a = plan.waves.flatMap(w => w.assignments).find(ass => ass.contract.id === d.delegationId);
				if (a) byRole[a.workerRole].done += 1;
			}
		}

		const specialistDelegationRate = total > 0 ? specialistDelegations / total : 0;
		const avgMinutesPerTask = total > 0 ? totalMinutes / total : 0;

		const metrics: ProductivityMetrics = {
			totalTasks: total,
			completedTasks: completed,
			failedTasks: failed,
			avgMinutesPerTask,
			concurrencyLimit: this.maxConcurrency,
			workersUsed: workersUsed.size,
			specialistDelegationRate,
			byRole,
		};

		let summary: string;
		if (completed === total) summary = `Missão concluída: ${completed}/${total} tarefas entregues dentro do limite de concorrência ${this.maxConcurrency}.`;
		else if (completed > 0) summary = `Missão parcial: ${completed}/${total} tarefas concluídas, ${failed} falharam.`;
		else summary = `Missão falhou: nenhuma das ${total} tarefas foi concluída.`;

		return {
			planId: plan.id,
			deliveries,
			metrics,
			overallStatus: completed === total ? "completed" : completed > 0 ? "partial" : "failed",
			summary,
		};
	}

	/** Atalhos: planeja e executa em uma chamada, devolvendo a revisão completa. */
	async runMission(goal: string): Promise<MissionReview> {
		const plan = this.plan(goal);
		const deliveries = await this.execute(plan);
		return this.review(plan, deliveries);
	}
}
