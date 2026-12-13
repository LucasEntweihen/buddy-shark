/**
 * Buddy Shark — Presets de densidade da navegação lateral.
 *
 * Três presets (Compacto, Confortável, Acessível) que enxugam o espaço da
 * rail lateral (largura, padding, altura de linha) ~30% no modo compacto
 * sem tocar no tamanho da fonte principal. A escolha é persistida em
 * `window.omsk.prefs` e aplicada a quente, sem reinício.
 */

export type DensityPreset = "compact" | "comfortable" | "accessible";

export interface DensityPresetConfig {
	label: string;
	/** Largura da rail lateral em px. */
	railWidth: number;
	/** Padding horizontal das linhas da rail em px. */
	paddingX: number;
	/** Altura de linha da rail em px. */
	rowHeight: number;
	/** Gap entre itens de navegação em px. */
	gap: number;
	/** Fator de escala relativo ao confortável (1.0). */
	scale: number;
}

/** ~30% menos espaço que o confortável na rail, fonte principal intocada. */
export const DENSITY_PRESETS: Record<DensityPreset, DensityPresetConfig> = {
	compact: {
		label: "Compacto",
		railWidth: 165,
		paddingX: 8,
		rowHeight: 24,
		gap: 6,
		scale: 0.85,
	},
	comfortable: {
		label: "Confortável",
		railWidth: 236,
		paddingX: 12,
		rowHeight: 30,
		gap: 8,
		scale: 1,
	},
	accessible: {
		label: "Acessível",
		railWidth: 280,
		paddingX: 16,
		rowHeight: 44,
		gap: 12,
		scale: 1.25,
	},
};

export const DEFAULT_PRESET: DensityPreset = "comfortable";

const PREFS_KEY = "densityPreset";

/** Chave de prefs usada para persistir a preferência. */
export const DENSITY_PREFS_KEY = PREFS_KEY;

/** Retorna a config do preset. */
export function getDensityConfig(preset: DensityPreset): DensityPresetConfig {
	return DENSITY_PRESETS[preset];
}

/** Persiste a preferência de densidade (aplica a quente via applyDensity). */
export async function saveDensityPreset(preset: DensityPreset): Promise<void> {
	await window.omsk.prefs.set(PREFS_KEY, preset);
}

/** Carrega a preferência persistida. Recorre ao padrão quando não houver. */
export async function loadDensityPreset(): Promise<DensityPreset> {
	try {
		const value = await window.omsk.prefs.get(PREFS_KEY);
		if (value === "compact" || value === "comfortable" || value === "accessible") return value;
	} catch {
		// Sem prefs ainda: usa o padrão.
	}
	return DEFAULT_PRESET;
}

/**
 * Aplica o preset ao elemento raiz: atributo data-density-preset e variáveis
 * CSS --omsk-density-*. Sem mexer em font-size (fonte principal intocada).
 */
export function applyDensity(preset: DensityPreset): void {
	const cfg = getDensityConfig(preset);
	const root = document.documentElement;
	root.dataset.densityPreset = preset;
	root.style.setProperty("--omsk-density-rail-width", `${cfg.railWidth}px`);
	root.style.setProperty("--omsk-density-padding-x", `${cfg.paddingX}px`);
	root.style.setProperty("--omsk-density-row-height", `${cfg.rowHeight}px`);
	root.style.setProperty("--omsk-density-gap", `${cfg.gap}px`);
	root.style.setProperty("--omsk-density-scale", String(cfg.scale));
}
