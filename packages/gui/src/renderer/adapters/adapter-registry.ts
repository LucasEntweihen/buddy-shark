/**
 * Buddy Shark — Registro de adaptadores de runtime.
 *
 * Mantém as instâncias de adaptador registradas, expõe consulta por id e
 * listagem, e executa a detecção (`detect()`) de cada adaptador para
 * reportar quais runtimes estão disponíveis com suas capacidades.
 *
 * Contratos: `RuntimeCapabilities` / `RuntimeAdapter` de buddy-contracts.ts.
 */

import type { RuntimeCapabilities, RuntimeAdapter } from "../../shared/buddy-contracts";

// ---------------------------------------------------------------------------
// Detecção
// ---------------------------------------------------------------------------

export interface DetectionResult {
	id: string;
	displayName: string;
	adapterType: RuntimeAdapter["adapterType"];
	available: boolean;
	capabilities: RuntimeCapabilities;
	version?: string;
	error?: string;
}

// ---------------------------------------------------------------------------
// Instância de adaptador (contrato + detecção)
// ---------------------------------------------------------------------------

export type RuntimeAdapterInstance = Omit<RuntimeAdapter, "detect"> & {
	detect(): Promise<DetectionResult> | DetectionResult;
};

// ---------------------------------------------------------------------------
// Registro
// ---------------------------------------------------------------------------

export class AdapterRegistry {
	private adapters = new Map<string, RuntimeAdapterInstance>();

	/** Registra uma instância de adaptador. Sobrescreve se o id já existir. */
	register(adapter: RuntimeAdapterInstance): void {
		this.adapters.set(adapter.id, adapter);
	}

	/** Remove um adaptador pelo id. Retorna true se existia e foi removido. */
	unregister(id: string): boolean {
		return this.adapters.delete(id);
	}

	/** Busca um adaptador pelo id. Retorna undefined quando não registrado. */
	get(id: string): RuntimeAdapterInstance | undefined {
		return this.adapters.get(id);
	}

	/** Lista todas as instâncias de adaptador registradas. */
	list(): RuntimeAdapterInstance[] {
		return [...this.adapters.values()];
	}

	/**
	 * Executa detect() de cada adaptador registrado e retorna os resultados,
	 * indicando quais runtimes estão disponíveis com suas capacidades.
	 * Falhas na detecção de um adaptador não impedem os demais.
	 */
	async detectAll(): Promise<DetectionResult[]> {
		const results: DetectionResult[] = [];

		for (const adapter of this.list()) {
			let detection: DetectionResult;
			try {
				detection = await Promise.resolve(adapter.detect());
			} catch (error) {
				detection = {
					id: adapter.id,
					displayName: adapter.displayName,
					adapterType: adapter.adapterType,
					available: false,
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
					version: adapter.version,
					error: error instanceof Error ? error.message : String(error),
				};
			}

			results.push({
				id: detection.id,
				displayName: detection.displayName ?? adapter.displayName,
				adapterType: detection.adapterType ?? adapter.adapterType,
				available: detection.available ?? false,
				capabilities: detection.capabilities ?? {},
				version: detection.version ?? adapter.version,
				error: detection.error,
			});
		}

		return results;
	}

	/** Retorna apenas os resultados de detecção disponíveis. */
	async detectAvailable(): Promise<DetectionResult[]> {
		const results = await this.detectAll();
		return results.filter((result) => result.available);
	}

	/** Quantidade de adaptadores registrados. */
	size(): number {
		return this.adapters.size;
	}

	/** Limpa todos os adaptadores registrados. */
	clear(): void {
		this.adapters.clear();
	}
}

// ---------------------------------------------------------------------------
// Instância padrão (singleton)
// ---------------------------------------------------------------------------

export const adapterRegistry = new AdapterRegistry();

export default adapterRegistry;
