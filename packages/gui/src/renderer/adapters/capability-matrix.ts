/**
 * Buddy Shark — Matriz de suporte por runtime.
 *
 * Mapeia cada runtime suportado (nativo/OpenCode/Antigravity/Claude Code/genérico)
 * a um nível de suporte A–E e ao conjunto de capacidades verificadas, compatível
 * com os contratos `RuntimeCapabilities` / `RuntimeAdapter` de buddy-contracts.ts.
 *
 * Níveis:
 *  A — suporte completo (praticamente todas as capacidades).
 *  B — suporte amplo (capacidades principais presentes, algumas ausentes).
 *  C — suporte parcial (apenas capacidades essenciais).
 *  D — suporte reduzido (poucas capacidades, funcionalidade limitada).
 *  E — sem suporte verificado (fallback genérico, capacidades mínimas).
 */

import type { RuntimeCapabilities, RuntimeAdapter } from "../../shared/buddy-contracts";

// ---------------------------------------------------------------------------
// Nível de suporte
// ---------------------------------------------------------------------------

export type SupportLevel = "A" | "B" | "C" | "D" | "E";

// ---------------------------------------------------------------------------
// Entrada da matriz
// ---------------------------------------------------------------------------

export interface CapabilityEntry {
	id: string;
	displayName: string;
	adapterType: RuntimeAdapter["adapterType"];
	level: SupportLevel;
	version?: string;
	capabilities: RuntimeCapabilities;
	verifiedAt?: string; // ISO-8601 da última verificação de capacidades
	notes?: string[];
}

// ---------------------------------------------------------------------------
// Matriz de suporte por runtime
// ---------------------------------------------------------------------------

export const CAPABILITY_MATRIX: CapabilityEntry[] = [
	{
		id: "native",
		displayName: "Runtime Nativo (Buddy Shark)",
		adapterType: "native",
		level: "A",
		version: "1.0.0",
		capabilities: {
			acp: true,
			apiHttp: true,
			sdk: true,
			cliStructured: true,
			pty: true,
			streaming: true,
			auth: true,
			cancellation: true,
			files: true,
			modelSelection: true,
		},
		verifiedAt: "2026-12-13T00:00:00Z",
		notes: ["Runtime próprio do Buddy Shark; suporte completo a todos os contratos."],
	},
	{
		id: "opencode",
		displayName: "OpenCode",
		adapterType: "acp",
		level: "B",
		version: "0.x",
		capabilities: {
			acp: true,
			apiHttp: false,
			sdk: false,
			cliStructured: false,
			pty: false,
			streaming: true,
			auth: false,
			cancellation: true,
			files: true,
			modelSelection: true,
		},
		verifiedAt: "2026-12-13T00:00:00Z",
		notes: ["Comunicação via protocolo ACP; sem PTY nem autenticação nativa."],
	},
	{
		id: "antigravity",
		displayName: "Google Antigravity",
		adapterType: "api",
		level: "C",
		version: "2.19.1",
		capabilities: {
			acp: false,
			apiHttp: true,
			sdk: false,
			cliStructured: false,
			pty: false,
			streaming: true,
			auth: true,
			cancellation: true,
			files: true,
			modelSelection: true,
		},
		verifiedAt: "2026-12-13T00:00:00Z",
		notes: ["API HTTP do Google Cloud Code Assist; requer DPoP e client version 2.19.1."],
	},
	{
		id: "claude-code",
		displayName: "Claude Code",
		adapterType: "cli",
		level: "B",
		version: "1.x",
		capabilities: {
			acp: false,
			apiHttp: false,
			sdk: false,
			cliStructured: true,
			pty: true,
			streaming: true,
			auth: true,
			cancellation: true,
			files: true,
			modelSelection: true,
		},
		verifiedAt: "2026-12-13T00:00:00Z",
		notes: ["Controle por CLI estruturada e PTY; sem SDK nem ACP nativos."],
	},
	{
		id: "generic",
		displayName: "Genérico",
		adapterType: "generic",
		level: "E",
		version: undefined,
		capabilities: {
			acp: false,
			apiHttp: false,
			sdk: false,
			cliStructured: false,
			pty: false,
			streaming: false,
			auth: false,
			cancellation: false,
			files: false,
			modelSelection: false,
		},
		verifiedAt: undefined,
		notes: ["Fallback sem capacidades verificadas; uso apenas como placeholder."],
	},
] as const;

// ---------------------------------------------------------------------------
// Índices de consulta
// ---------------------------------------------------------------------------

export const CAPABILITY_MATRIX_BY_ID: ReadonlyMap<string, CapabilityEntry> = new Map(
	CAPABILITY_MATRIX.map((entry) => [entry.id, entry]),
);

const capabilityMatrixByLevel = new Map<SupportLevel, CapabilityEntry[]>();
for (const level of ["A", "B", "C", "D", "E"] as SupportLevel[]) {
	capabilityMatrixByLevel.set(level, CAPABILITY_MATRIX.filter((entry) => entry.level === level));
}
export const CAPABILITY_MATRIX_BY_LEVEL: ReadonlyMap<SupportLevel, CapabilityEntry[]> =
	capabilityMatrixByLevel;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Busca uma entrada pelo id do runtime. Retorna undefined quando não há entrada. */
export function findCapabilityEntry(id: string): CapabilityEntry | undefined {
	return CAPABILITY_MATRIX_BY_ID.get(id);
}

/** Busca o nível de suporte de um runtime pelo id. Default: "E". */
export function supportLevelFor(id: string): SupportLevel {
	return findCapabilityEntry(id)?.level ?? "E";
}

/** Retorna as capacidades verificadas de um runtime pelo id. Default: todas false. */
export function capabilitiesFor(id: string): RuntimeCapabilities {
	const entry = findCapabilityEntry(id);
	return entry ? entry.capabilities : { acp: false, apiHttp: false, sdk: false, cliStructured: false, pty: false, streaming: false, auth: false, cancellation: false, files: false, modelSelection: false };
}

/** Conta quantas capacidades estão ativas em uma entrada. */
export function countActiveCapabilities(capabilities: RuntimeCapabilities): number {
	return Object.values(capabilities).filter(Boolean).length;
}

/** Verifica se uma capacidade específica é suportada por um runtime. */
export function hasCapability(id: string, capability: keyof RuntimeCapabilities): boolean {
	const entry = findCapabilityEntry(id);
	return Boolean(entry?.capabilities[capability]);
}

export default CAPABILITY_MATRIX;
