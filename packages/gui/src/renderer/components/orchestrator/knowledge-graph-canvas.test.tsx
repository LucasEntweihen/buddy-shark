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

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { KnowledgeGraphCanvas } from "./knowledge-graph-canvas";
import type { KnowledgeNode, KnowledgeEdge } from "../../../../shared/buddy-contracts";

function node(overrides: Partial<KnowledgeNode> = {}): KnowledgeNode {
	return {
		id: overrides.id ?? "node-1",
		title: overrides.title ?? "Nó",
		type: overrides.type ?? "note",
		body: overrides.body ?? "corpo",
		tags: [],
		provenance: overrides.provenance ?? "USER_CREATED",
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	};
}

function edge(
	overrides: Partial<KnowledgeEdge> = {},
): KnowledgeEdge {
	return {
		id: overrides.id ?? "edge-1",
		sourceId: overrides.sourceId ?? "node-1",
		targetId: overrides.targetId ?? "node-2",
		relation: "links_to",
		confidenceLevel: "EXTRACTED",
		weight: 1,
		provenance: overrides.provenance ?? "EXTRACTED",
		createdAt: new Date().toISOString(),
		...overrides,
	};
}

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

	it("renderiza nós e arestas (SVG contém <line> e <circle>)", () => {
		render(<KnowledgeGraphCanvas nodes={nodes} edges={edges} />);

		const svg = screen.getByRole("region", { name: /grafo/i })?.closest("svg") ?? screen.getByText(/grafo/i);
		// fallback: queremos garantir que o svg esteja presente
		expect(document.querySelectorAll("svg line")).toHaveLength(edges.length);
		expect(document.querySelectorAll("svg circle")).toHaveLength(nodes.length);
	});

	it("diferencia proveniência por cor (classe ou atributo diferente)", () => {
		render(<KnowledgeGraphCanvas nodes={nodes} edges={edges} />);

		const circles = document.querySelectorAll("svg circle");
		expect(circles).toHaveLength(3);

		const classes = Array.from(circles).map((c) => c.getAttribute("class"));
		// cada nó de proveniência distinta deve ter classe/atributo distinto
		expect(new Set(classes).size).toBeGreaterThan(1);
	});

	it("chama onNodeSelect ao clicar em nó", () => {
		const onNodeSelect = vi.fn();
		render(<KnowledgeGraphCanvas nodes={nodes} edges={edges} onNodeSelect={onNodeSelect} />);

		const circles = document.querySelectorAll("svg circle");
		fireEvent.click(circles[0]);

		expect(onNodeSelect).toHaveBeenCalledTimes(1);
		expect(onNodeSelect).toHaveBeenCalledWith("n1");
	});

	it("renderiza backlinks (arestas de entrada) visíveis", () => {
		const onNodeSelect = vi.fn();
		render(<KnowledgeGraphCanvas nodes={nodes} edges={edges} onNodeSelect={onNodeSelect} />);

		// n1 tem um backlink de n3 (e2 aponta para n1)
		expect(document.querySelectorAll("svg line")).toHaveLength(2);
		expect(onNodeSelect).not.toHaveBeenCalled();
	});
});
