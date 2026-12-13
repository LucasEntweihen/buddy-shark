/**
 * Buddy Shark — Contratos compartilhados versionados (v1.0.0).
 *
 * Tipos para Workspace, WorkspaceRoom, Participant, TerminalProcess,
 * KnowledgeNote/Node/Edge, GenerativeSurface e PermissionRequest.
 * Validados em ambas as fronteiras (entrada e execução) com zod.
 */

import { z } from "zod";

// ============================================================================
// Versão do contrato
// ============================================================================

export const BUDDY_CONTRACT_VERSION = 1;

// ============================================================================
// Workspace / Sala de trabalho / Participante
// ============================================================================

export const WorkspaceRoomSchema = z.object({
	id: z.string().uuid(),
	title: z.string().min(1).max(200),
	workspaceId: z.string().uuid(),
	goal: z.string().max(2000),
	participantIds: z.array(z.string().uuid()),
	sharedContextRefs: z.array(z.string().uuid()),
	artifactIds: z.array(z.string().uuid()),
	status: z.enum([
		"idle",
		"active",
		"waiting_user",
		"completed",
		"error",
	]),
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
});

export type WorkspaceRoom = z.infer<typeof WorkspaceRoomSchema>;

export const ParticipantSchema = z.object({
	id: z.string().uuid(),
	roomId: z.string().uuid(),
	adapterId: z.string().min(1),
	runtimeLabel: z.string().min(1).max(100),
	nativeSessionId: z.string().optional(),
	terminalId: z.string().optional(),
	worktreePath: z.string().optional(),
	capabilities: z.array(z.string().min(1)),
	permissionProfileId: z.string().uuid(),
	status: z.enum([
		"starting",
		"ready",
		"working",
		"waiting_input",
		"done",
		"error",
		"stopped",
	]),
	lastEventAt: z.string().datetime().optional(),
});

export type Participant = z.infer<typeof ParticipantSchema>;

// ============================================================================
// Adaptador de runtime
// ============================================================================

export const RuntimeCapabilitiesSchema = z.object({
	acp: z.boolean().default(false),
	apiHttp: z.boolean().default(false),
	sdk: z.boolean().default(false),
	cliStructured: z.boolean().default(false),
	pty: z.boolean().default(false),
	streaming: z.boolean().default(false),
	auth: z.boolean().default(false),
	cancellation: z.boolean().default(false),
	files: z.boolean().default(false),
	modelSelection: z.boolean().default(false),
});

export type RuntimeCapabilities = z.infer<typeof RuntimeCapabilitiesSchema>;

export const RuntimeAdapterSchema = z.object({
	id: z.string().min(1),
	displayName: z.string().min(1),
	adapterType: z.enum(["native", "acp", "api", "sdk", "cli", "generic"]),
	capabilities: RuntimeCapabilitiesSchema,
	version: z.string().optional(),
	detected: z.boolean().default(false),
});

export type RuntimeAdapter = z.infer<typeof RuntimeAdapterSchema>;

// ============================================================================
// Terminal / Processo
// ============================================================================

export const TerminalProcessSchema = z.object({
	id: z.string().uuid(),
	roomId: z.string().uuid().optional(),
	participantId: z.string().uuid().optional(),
	pid: z.number().nullable(),
	ppid: z.number().nullable(),
	command: z.string().min(1),
	args: z.array(z.string()).default([]),
	cwd: z.string().min(1),
	env: z.record(z.string()).default({}),
	pty: z.boolean().default(false),
	status: z.enum(["starting", "running", "waiting_input", "done", "error", "stopped"]),
	exitCode: z.number().nullable(),
	startedAt: z.string().datetime(),
	finishedAt: z.string().datetime().nullable(),
	stdoutLines: z.number().default(0),
	stderrLines: z.number().default(0),
	createdBy: z.enum(["user", "agent", "system", "tool"]),
});

export type TerminalProcess = z.infer<typeof TerminalProcessSchema>;

// ============================================================================
// Conhecimento (Mente em Teia)
// ============================================================================

export const KnowledgeNodeSchema = z.object({
	id: z.string().uuid(),
	title: z.string().min(1).max(300),
	type: z.enum([
		"note",
		"concept",
		"decision",
		"project",
		"file",
		"symbol",
		"session",
		"task",
		"source",
		"artifact",
	]),
	body: z.string(),
	path: z.string().optional(),
	tags: z.array(z.string()).default([]),
	confidence: z.number().min(0).max(1).nullable().default(null),
	trust: z.enum([
		"USER_VERIFIED",
		"SOURCE_VERIFIED",
		"AI_GENERATED",
		"AI_INFERRED",
		"UNVERIFIED",
		"CONFLICTING",
	]).default("UNVERIFIED"),
	provenance: z.enum([
		"EXTRACTED",
		"INFERRED",
		"USER_CREATED",
		"AI_PROPOSED",
		"IMPORTED",
	]).default("USER_CREATED"),
	sourceFile: z.string().optional(),
	sourceLine: z.number().nullable().default(null),
	sourceSession: z.string().optional(),
	extractedAt: z.string().datetime().optional(),
	parserVersion: z.string().optional(),
	confidenceLevel: z.string().optional(),
	approvedBy: z.string().optional(),
	approvedAt: z.string().datetime().optional(),
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
});

export type KnowledgeNode = z.infer<typeof KnowledgeNodeSchema>;

export const KnowledgeEdgeSchema = z.object({
	id: z.string().uuid(),
	sourceId: z.string().uuid(),
	targetId: z.string().uuid(),
	relation: z.enum([
		"links_to",
		"mentions",
		"cites",
		"implements",
		"depends_on",
		"calls",
		"belongs_to",
		"derived_from",
		"contradicts",
		"supersedes",
		"discovered_in",
		"created_by",
	]),
	confidenceLevel: z.enum(["EXTRACTED", "INFERRED", "AMBIGUOUS"]).default("EXTRACTED"),
	weight: z.number().min(0).max(1).default(1),
	provenance: z.enum([
		"EXTRACTED",
		"INFERRED",
		"USER_CREATED",
		"AI_PROPOSED",
		"IMPORTED",
	]).default("EXTRACTED"),
	confidence: z.number().min(0).max(1).nullable().default(null),
	createdAt: z.string().datetime(),
});

export type KnowledgeEdge = z.infer<typeof KnowledgeEdgeSchema>;

// ============================================================================
// Generative UI
// ============================================================================

export const GenerativeComponentSchema = z.object({
	id: z.string().uuid(),
	type: z.string().min(1), // componente permitido do catálogo
	props: z.record(z.unknown()).default({}),
});

export type GenerativeComponent = z.infer<typeof GenerativeComponentSchema>;

export const GenerativeActionSchema = z.object({
	id: z.string().uuid(),
	type: z.string().min(1),
	payload: z.record(z.unknown()).default({}),
	requiresApproval: z.boolean().default(false),
});

export type GenerativeAction = z.infer<typeof GenerativeActionSchema>;

export const GenerativeSurfaceSchema = z.object({
	version: z.number().default(BUDDY_CONTRACT_VERSION),
	surfaceId: z.string().uuid(),
	roomId: z.string().uuid(),
	participantId: z.string().uuid(),
	sessionRef: z.string().uuid(),
	title: z.string().min(1).max(200),
	components: z.array(GenerativeComponentSchema).max(100),
	actions: z.array(GenerativeActionSchema).max(50),
	state: z.enum([
		"draft",
		"streaming",
		"ready",
		"running",
		"awaiting_approval",
		"complete",
		"error",
		"cancelled",
	]),
	provenance: z.array(z.string()).default([]),
});

export type GenerativeSurface = z.infer<typeof GenerativeSurfaceSchema>;

// Limites de payload GenUI
export const GENERATIVE_UI_LIMITS = {
	maxComponents: 100,
	maxActions: 50,
	maxStringLength: 10_000,
	maxArrayLength: 1_000,
	maxImageBuffers: 10,
	maxDepth: 10,
} as const;

// ============================================================================
// Permissão / aprovação
// ============================================================================

export const PermissionRequestSchema = z.object({
	id: z.string().uuid(),
	roomId: z.string().uuid().optional(),
	participantId: z.string().uuid().optional(),
	action: z.string().min(1),
	target: z.string().min(1),
	reason: z.string().max(1000),
	status: z.enum(["pending", "approved", "denied", "revoked"]).default("pending"),
	requestedAt: z.string().datetime(),
	decidedAt: z.string().datetime().nullable(),
	decidedBy: z.string().optional(),
});

export type PermissionRequest = z.infer<typeof PermissionRequestSchema>;

// ============================================================================
// Rich content — LaTeX / Mermaid render targets
// ============================================================================

export const LatexBlockSchema = z.object({
	id: z.string().min(1),
	latex: z.string().min(1).max(10_000),
	mode: z.enum(["inline", "display"]).default("inline"),
	fontSize: z.number().min(8).max(72).default(16),
	zoom: z.number().min(0.5).max(2).default(1),
	raw: z.boolean().default(false),
	streaming: z.boolean().default(false),
	error: z.string().optional(),
	renderedHtml: z.string().optional(),
});

export type LatexBlock = z.infer<typeof LatexBlockSchema>;

export const MermaidBlockSchema = z.object({
	id: z.string().min(1),
	code: z.string().min(1).max(50_000),
	svg: z.string().optional(),
	error: z.string().optional(),
	theme: z.string().optional(),
	zoom: z.number().min(0.25).max(4).default(1),
});

export type MermaidBlock = z.infer<typeof MermaidBlockSchema>;

// Densidade de renderização do conteúdo rico (GUI, independente de tarefa).
export const DensityPresetSchema = z.enum(["compact", "comfortable", "accessible"]);

export type DensityPreset = z.infer<typeof DensityPresetSchema>;

// ============================================================================
// Envelope de tarefa (multi-agente)
// ============================================================================

export const TaskEnvelopeSchema = z.object({
	id: z.string().uuid(),
	roomId: z.string().uuid(),
	goal: z.string().min(1).max(2000),
	successCriteria: z.string().max(2000).optional(),
	participantIds: z.array(z.string().uuid()),
	artifactIds: z.array(z.string().uuid()),
	dependencyIds: z.array(z.string().uuid()),
	status: z.enum(["idle", "active", "waiting_user", "completed", "error"]),
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
});

export type TaskEnvelope = z.infer<typeof TaskEnvelopeSchema>;

// ============================================================================
// Validadores exportados
// ============================================================================

export function validateWorkspaceRoom(data: unknown): WorkspaceRoom {
	return WorkspaceRoomSchema.parse(data);
}

export function validateParticipant(data: unknown): Participant {
	return ParticipantSchema.parse(data);
}

export function validateGenerativeSurface(data: unknown): GenerativeSurface {
	return GenerativeSurfaceSchema.parse(data);
}

export function validateKnowledgeNode(data: unknown): KnowledgeNode {
	return KnowledgeNodeSchema.parse(data);
}

export function validateKnowledgeEdge(data: unknown): KnowledgeEdge {
	return KnowledgeEdgeSchema.parse(data);
}

export function validateTerminalProcess(data: unknown): TerminalProcess {
	return TerminalProcessSchema.parse(data);
}

export function validatePermissionRequest(data: unknown): PermissionRequest {
	return PermissionRequestSchema.parse(data);
}

export function validateTaskEnvelope(data: unknown): TaskEnvelope {
	return TaskEnvelopeSchema.parse(data);
}

export function validateLatexBlock(data: unknown): LatexBlock {
	return LatexBlockSchema.parse(data);
}

export function validateMermaidBlock(data: unknown): MermaidBlock {
	return MermaidBlockSchema.parse(data);
}

export function validateDensityPreset(data: unknown): DensityPreset {
	return DensityPresetSchema.parse(data);
}
