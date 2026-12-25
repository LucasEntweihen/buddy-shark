/**
 * Testes do TeiaVaultStore (Buddy Shark — Mente em Teia).
 *
 * Usa um banco SQLite temporário em diretório temp (não ~/.buddy-shark real).
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { TeiaVaultStore } from "./teia-vault";
import type { KnowledgeNode, KnowledgeEdge } from "../../shared/buddy-contracts";

function newId(): string {
	// UUID v4 válido (8-4-4-4-12 hex)
	const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");
	return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${hex()}-${hex()}${hex()}${hex()}`;
}

function newNode(overrides: Partial<KnowledgeNode> = {}): KnowledgeNode {
	return {
		...overrides,
		id: overrides.id ?? newId(),
		title: overrides.title ?? "Nota de teste",
		type: overrides.type ?? "note",
		body: overrides.body ?? "Corpo da nota de teste",
		tags: overrides.tags ?? ["teste"],
		provenance: overrides.provenance ?? "USER_CREATED",
		trust: overrides.trust ?? "UNVERIFIED",
		confidence: overrides.confidence ?? null,
		sourceLine: overrides.sourceLine ?? null,
		createdAt: overrides.createdAt ?? new Date().toISOString(),
		updatedAt: overrides.updatedAt ?? new Date().toISOString(),
	};
}

function newEdge(
	sourceId: string = newId(),
	targetId: string = newId(),
	overrides: Partial<KnowledgeEdge> = {},
): KnowledgeEdge {
	return {
		...overrides,
		id: overrides.id ?? newId(),
		sourceId: overrides.sourceId ?? sourceId,
		targetId: overrides.targetId ?? targetId,
		relation: overrides.relation ?? "links_to",
		confidenceLevel: overrides.confidenceLevel ?? "EXTRACTED",
		provenance: overrides.provenance ?? "EXTRACTED",
		confidence: overrides.confidence ?? null,
		weight: overrides.weight ?? 1,
		createdAt: overrides.createdAt ?? new Date().toISOString(),
	};
}

describe("TeiaVaultStore", () => {
	let dir: string;
	let dbPath: string;
	let store: TeiaVaultStore;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "teia-vault-test-"));
		dbPath = join(dir, "teia.sqlite");
		store = new TeiaVaultStore(dbPath);
	});

	afterEach(() => {
		store.close();
		rmSync(dir, { recursive: true, force: true });
	});

	describe("saveNode + getNode", () => {
		it("salva e recupera uma nota", () => {
			const node = newNode({ title: "Minha nota" });
			const saved = store.saveNode(node);
			expect(saved.id).toBe(node.id);
			expect(saved.title).toBe("Minha nota");

			const found = store.getNode(node.id);
			expect(found).not.toBeNull();
			expect(found?.title).toBe("Minha nota");
		});

		it("retorna null para nota inexistente", () => {
			expect(store.getNode("nao-existe")).toBeNull();
		});
	});

	describe("saveNode idempotente", () => {
		it("salvar duas vezes com mesmo id não duplica", () => {
			const node = newNode();
			store.saveNode(node);
			store.saveNode({ ...node, title: "Atualizado" });
			const all = store.listNodes();
			expect(all.length).toBe(1);
			expect(all[0].title).toBe("Atualizado");
		});
	});

	describe("updateNode", () => {
		it("atualiza campos parciais e preserva os demais", () => {
			const node = newNode({ title: "Original", body: "corpo original" });
			store.saveNode(node);
			const updated = store.updateNode(node.id, { title: "Novo título" });
			expect(updated).not.toBeNull();
			expect(updated?.title).toBe("Novo título");
			expect(updated?.body).toBe("corpo original");
		});

		it("retorna null para nó inexistente", () => {
			expect(store.updateNode("nao-existe", { title: "x" })).toBeNull();
		});
	});

	describe("deleteNode", () => {
		it("exclui o nó", () => {
			const node = newNode();
			store.saveNode(node);
			expect(store.deleteNode(node.id)).toBe(true);
			expect(store.getNode(node.id)).toBeNull();
		});

		it("exclui arestas de entrada e saída incidentes", () => {
			const a = newNode({ title: "A" });
			const b = newNode({ title: "B" });
			store.saveNode(a);
			store.saveNode(b);
			const edge = newEdge(a.id, b.id);
			store.saveEdge(edge);

			store.deleteNode(a.id);
			expect(store.getNode(a.id)).toBeNull();
			expect(store.getEdge(edge.id)).toBeNull();
		});

		it("retorna false para nó inexistente", () => {
			expect(store.deleteNode("nao-existe")).toBe(false);
		});
	});

	describe("saveEdge + getEdge", () => {
		it("salva e recupera uma aresta", () => {
			const edge = newEdge();
			const saved = store.saveEdge(edge);
			expect(saved.id).toBe(edge.id);

			const found = store.getEdge(edge.id);
			expect(found).not.toBeNull();
			expect(found?.relation).toBe("links_to");
		});

		it("retorna null para aresta inexistente", () => {
			expect(store.getEdge("nao-existe")).toBeNull();
		});
	});

	describe("deleteEdge", () => {
		it("exclui uma aresta", () => {
			const edge = newEdge();
			store.saveEdge(edge);
			expect(store.deleteEdge(edge.id)).toBe(true);
			expect(store.getEdge(edge.id)).toBeNull();
		});

		it("retorna false para aresta inexistente", () => {
			expect(store.deleteEdge("nao-existe")).toBe(false);
		});
	});

	describe("outgoingEdges", () => {
		it("retorna arestas de saída de um nó", () => {
			const a = newNode({ title: "A" });
			const b = newNode({ title: "B" });
			store.saveNode(a);
			store.saveNode(b);
			store.saveEdge(newEdge(a.id, b.id));
			store.saveEdge(newEdge(a.id, b.id));

			const out = store.outgoingEdges(a.id);
			expect(out.length).toBe(2);
		});
	});

	describe("incomingEdges", () => {
		it("retorna arestas de entrada (backlinks) de um nó", () => {
			const a = newNode({ title: "A" });
			const b = newNode({ title: "B" });
			store.saveNode(a);
			store.saveNode(b);
			store.saveEdge(newEdge(a.id, b.id));

			const inEdges = store.incomingEdges(b.id);
			expect(inEdges.length).toBe(1);
			expect(inEdges[0].sourceId).toBe(a.id);
		});
	});

	describe("neighbors", () => {
		it("retorna vizinhos com direção (in/out)", () => {
			const a = newNode({ title: "A" });
			const b = newNode({ title: "B" });
			store.saveNode(a);
			store.saveNode(b);
			store.saveEdge(newEdge(a.id, b.id));

			const neighA = store.neighbors(a.id);
			expect(neighA.length).toBe(1);
			expect(neighA[0].direction).toBe("out");
			expect(neighA[0].node.id).toBe(b.id);

			const neighB = store.neighbors(b.id);
			expect(neighB.length).toBe(1);
			expect(neighB[0].direction).toBe("in");
			expect(neighB[0].node.id).toBe(a.id);
		});
	});

	describe("searchNodes", () => {
		it("busca por título e corpo (case-insensitive)", () => {
			store.saveNode(newNode({ title: "Alpha", body: "conteudo único alfa" }));
			store.saveNode(newNode({ title: "Beta", body: "outro conteudo" }));

			const found = store.searchNodes("ALFA");
			expect(found.length).toBe(1);
			expect(found[0].title).toBe("Alpha");
		});
	});

	describe("listNodesByTag", () => {
		it("filtra por tag", () => {
			store.saveNode(newNode({ tags: ["urgente"] }));
			store.saveNode(newNode({ tags: ["normal"] }));

			const urgentes = store.listNodesByTag("urgente");
			expect(urgentes.length).toBe(1);
			expect(urgentes[0].tags).toContain("urgente");
		});
	});

	describe("proveniência preservada", () => {
		it("mantém EXTRACTED, INFERRED, USER_CREATED, AI_PROPOSED, IMPORTED distintos", () => {
			const provenances: KnowledgeNode["provenance"][] = [
				"EXTRACTED",
				"INFERRED",
				"USER_CREATED",
				"AI_PROPOSED",
				"IMPORTED",
			];
			provenances.forEach((p, i) =>
				store.saveNode(newNode({ title: `N${i}`, provenance: p })),
			);

			const all = store.listNodes();
			const savedProvs = all.map((n) => n.provenance).sort();
			expect(savedProvs).toEqual([...provenances].sort());
		});
	});

	describe("close()", () => {
		it("fecha o banco sem erro", () => {
			store.saveNode(newNode());
			expect(() => store.close()).not.toThrow();
		});

		it("não consulta após close", () => {
			store.close();
			expect(() => store.listNodes()).toThrow();
		});
	});
});
