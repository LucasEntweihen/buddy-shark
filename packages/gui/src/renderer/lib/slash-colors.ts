import type { CSSProperties } from "react";

/**
 * Cores dos comandos de barra especiais no compositor e na transcrição.
 *
 * Reutiliza a mesma especificação de glow usada pelo TUI (SPECIAL_SLASH_COMMANDS
 * no pacote coding-agent) — cada comando de barra conhecido recebe um gradiente
 * de duas cores com período de animação distinto. Comandos desconhecidos
 * recebem uma variação de tom estável derivada do nome.
 *
 * Toda cor usada aqui é puramente de apresentação; nenhum comportamento do
 * harness depende dessas classes.
 */

export interface SlashCommandColor {
	/** Primeira cor do gradiente (HSL). */
	readonly h1: number;
	/** Segunda cor do gradiente (HSL). */
	readonly h2: number;
	/** Período da animação de sweep em ms. */
	readonly periodMs: number;
	/** Nível de importância (afeta badge em transcrições). */
	readonly importance: "critical" | "high" | "elevated" | "standard";
}

/** Especs conhecidas, espelhando SPECIAL_SLASH_COMMANDS do TUI. */
const SLASH_SPECS: Record<string, SlashCommandColor> = {
	"/promaxthink": { h1: 330, h2: 420, periodMs: 1350, importance: "critical" },
	"/ultrathink": { h1: 0, h2: 330, periodMs: 1800, importance: "critical" },
	"/doomania": { h1: 125, h2: 315, periodMs: 1100, importance: "critical" },
	"/orchestrate": { h1: 150, h2: 280, periodMs: 1700, importance: "critical" },
	"/workflowz": { h1: 30, h2: 150, periodMs: 1500, importance: "critical" },
	"/security": { h1: 350, h2: 395, periodMs: 1250, importance: "critical" },
	"/sec-review": { h1: 0, h2: 48, periodMs: 1300, importance: "critical" },
	"/orchestrator": { h1: 255, h2: 310, periodMs: 1700, importance: "critical" },
	"/xlr8": { h1: 175, h2: 225, periodMs: 750, importance: "high" },
	"/fastthinkworkerz": { h1: 42, h2: 115, periodMs: 950, importance: "high" },
	"/deepseaneuron": { h1: 185, h2: 250, periodMs: 1650, importance: "high" },
	"/vibecoding": { h1: 28, h2: 285, periodMs: 1650, importance: "high" },
	"/vibe": { h1: 350, h2: 405, periodMs: 1400, importance: "high" },
	"/wave": { h1: 190, h2: 260, periodMs: 1450, importance: "high" },
	"/shark": { h1: 190, h2: 220, periodMs: 1600, importance: "high" },
	"/plan": { h1: 195, h2: 240, periodMs: 1550, importance: "high" },
};

/** Hash determinístico (FNV-1a 32-bit) para cores estáveis de comandos desconhecidos. */
function hashCommandName(name: string): number {
	let h = 2166136261;
	for (let i = 0; i < name.length; i++) {
		h ^= name.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

/** Resolve a cor de apresentação para qualquer comando de barra. */
export function resolveSlashCommandColor(command: string): SlashCommandColor {
	const lower = command.toLowerCase();
	if (SLASH_SPECS[lower]) return SLASH_SPECS[lower];
	const hue = hashCommandName(lower) % 360;
	return {
		h1: hue,
		h2: (hue + 60) % 360,
		periodMs: 1500,
		importance: "standard",
	};
}

/** Classes + estilo CSS do gradiente animado para um comando de barra no input/compositor. */
export function slashCommandGlowStyle(command: string): {
	style: CSSProperties;
	className: string;
} {
	const { h1, h2 } = resolveSlashCommandColor(command);
	const slug = command.slice(1).toLowerCase().replace(/[^a-z0-9-]/g, "-");
	return {
		style: {
			background: `linear-gradient(90deg, hsl(${h1}, 80%, 55%), hsl(${h2}, 80%, 55%))`,
			WebkitBackgroundClip: "text",
			WebkitTextFillColor: "transparent",
		} as unknown as CSSProperties,
		className: `omsk-slash-glow omsk-slash-${slug}`,
	};
}
