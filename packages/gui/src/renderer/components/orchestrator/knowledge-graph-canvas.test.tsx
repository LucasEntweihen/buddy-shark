/**
 * Testes do KnowledgeGraphCanvas (Buddy Shark — Mente em Teia).
 *
 * O componente ainda será implementado em paralelo; estes testes definem o contrato:
 * - props: nodes (KnowledgeNode[]), edges (KnowledgeEdge[]), onNodeSelect?(nodeId) => void
 * - renderiza <svg> com <line> (arestas) e <circle> (nós)
 * - proveniência diferenciada por classe/cor
 * - clique em nó chama onNodeSelect
 * - backlinks (arestas de entrada) renderizados
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { parseHTML } from "linkedom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent } from "@testing-library/react";
import { I18nProvider } from "../../lib/i18n";
import { KnowledgeGraphCanvas } from "./knowledge-graph-canvas";
import type { KnowledgeNode, KnowledgeEdge } from "../../../shared/buddy-contracts";

const { document, window, Event, HTMLElement, Element, Node } = parseHTML("<html><body></body></html>");
const globals = globalThis as Record<string, unknown>;
Object.assign(globals, { document, window, Event, HTMLElement, Element, Node, IS_REACT_ACT_ENVIRONMENT: true });
globals.requestAnimationFrame = (callback: () => void) => setTimeout(callback, 0);

function node(overrides: Partial<KnowledgeNode> = {}): KnowledgeNode {
	return {
		...overrides,
		id: overrides.id ?? "node-1",
		title: overrides.title ?? "Nó",
		type: overrides.type ?? "note",
		body: overrides.body ?? "corpo",
		tags: overrides.tags ?? [],
		provenance: overrides.provenance ?? "USER_CREATED",
		trust: overrides.trust ?? "UNVERIFIED",
		confidence: overrides.confidence ?? null,
		sourceLine: overrides.sourceLine ?? null,
		createdAt: overrides.createdAt ?? new Date().toISOString(),
		updatedAt: overrides.updatedAt ?? new Date().toISOString(),
	};
}

function edge(
	overrides: Partial<KnowledgeEdge> = {},
): KnowledgeEdge {
	return {
		...overrides,
		id: overrides.id ?? "edge-1",
		sourceId: overrides.sourceId ?? "node-1",
		targetId: overrides.targetId ?? "node-2",
		relation: overrides.relation ?? "links_to",
		confidenceLevel: overrides.confidenceLevel ?? "EXTRACTED",
		confidence: overrides.confidence ?? null,
		weight: overrides.weight ?? 1,
		provenance: overrides.provenance ?? "EXTRACTED",
		createdAt: overrides.createdAt ?? new Date().toISOString(),
	};
}

let container: Element;
let root: Root;

async function mount(element: ReactElement): Promise<void> {
	container = document.createElement("div") as unknown as Element;
	document.body.appendChild(container as never);
	root = createRoot(container);
	await act(async () => {
		root.render(<I18nProvider>{element}</I18nProvider>);
	});
}

afterEach(async () => {
	await act(async () => {
		root.unmount();
	});
	container.remove();
});

describe("KnowledgeGraphCanvas", () => {
	const nodes = [
		node({ id: "n1", title: "Nó A", provenance: "USER_CREATED" }),
		node({ id: "n2", title: "Nó B", provenance: "EXTRACTED" }),
		node({ id: "n3", title: "Nó C", provenance: "AI_PROPOSED" }),
	];

	const edges = [
		edge({ id: "e1", sourceId: "n1", targetId: "n2", relation: "links_to" }),
		edge({ id: "e2", sourceId: "n3", targetId: "n1", relation: "cites" }), // backlink para n1
	];

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("renderiza nós e arestas (SVG contém <line> e <circle>)", async () => {
		await mount(<KnowledgeGraphCanvas nodes={nodes} edges={edges} />);

		expect(document.querySelectorAll("svg line")).toHaveLength(edges.length);
		expect(document.querySelectorAll("svg circle")).toHaveLength(nodes.length);
	});

	it("diferencia proveniência por cor (classe ou atributo diferente)", async () => {
		await mount(<KnowledgeGraphCanvas nodes={nodes} edges={edges} />);

		const circles = document.querySelectorAll("svg circle");
		expect(circles).toHaveLength(3);

		const fills = Array.from(circles).map((c) => c.getAttribute("fill"));
		// cada nó de proveniência distinta deve ter cor distinta
		expect(new Set(fills).size).toBeGreaterThan(1);
	});

	it("chama onNodeSelect ao clicar em nó", async () => {
		const onNodeSelect = vi.fn();
		await mount(<KnowledgeGraphCanvas nodes={nodes} edges={edges} onNodeSelect={onNodeSelect} />);

		const circles = document.querySelectorAll("svg circle");
		fireEvent.click(circles[0]);

		expect(onNodeSelect).toHaveBeenCalledTimes(1);
		expect(onNodeSelect).toHaveBeenCalledWith("n1");
	});

	it("renderiza backlinks (arestas de entrada) visíveis", async () => {
		const onNodeSelect = vi.fn();
		await mount(<KnowledgeGraphCanvas nodes={nodes} edges={edges} onNodeSelect={onNodeSelect} />);

		// n1 tem um backlink de n3 (e2 aponta para n1)
		expect(document.querySelectorAll("svg line")).toHaveLength(2);
		expect(onNodeSelect).not.toHaveBeenCalled();
	});
});
