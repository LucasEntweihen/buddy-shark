/**
 * Mente em Teia — vault de notas do Knowledge Graph.
 *
 * Gerencia nós (notas) e arestas (relações) conforme os contratos em
 * packages/gui/src/shared/buddy-contracts.ts (KnowledgeNodeSchema /
 * KnowledgeEdgeSchema), sem dependência do Graphify. Todas as operações
 * são idempotentes: salvar/criar/editar com o mesmo conteúdo não duplica
 * nós nem arestas, e remover aresta/aresta-inexistente é um no-op.
 */
import { createStore } from "zustand/vanilla";
import type { KnowledgeEdge, KnowledgeNode } from "../../shared/buddy-contracts";

const now = (): string => new Date().toISOString();



function ensureTags(tags: string[] | undefined): string[] {
	return [...new Set(tags ?? [])];
}

/** Ordena nós por updatedAt desc, depois title. */
function sortNodes(nodes: KnowledgeNode[]): KnowledgeNode[] {
	return [...nodes].sort((a, b) => {
		if (b.updatedAt !== a.updatedAt) {
			return b.updatedAt.localeCompare(a.updatedAt);
		}
		return a.title.localeCompare(b.title);
	});
}

export interface TeiaVaultStore {
	nodes: KnowledgeNode[];
	edges: KnowledgeEdge[];

	// ---- nós (notas) ----
	/** Cria uma nota. `id` opcional: quando ausente, gera UUID. Idempotente por id. */
	createNote: (input: Omit<KnowledgeNode, "id" | "createdAt" | "updatedAt"> & { id?: string }) => KnowledgeNode;
	/** Lê uma nota por id. Retorna undefined quando não existe. */
	readNote: (id: string) => KnowledgeNode | undefined;
	/** Edita campos de uma nota existente. Sem efeito quando o id não existe. */
	editNote: (id: string, patch: Partial<Omit<KnowledgeNode, "id" | "createdAt">>) => void;
	/** Salva (upsert) uma nota completa. Idempotente. */
	saveNote: (note: KnowledgeNode) => void;
	/** Renomeia uma nota. Sem efeito quando o id não existe ou o título já é igual. */
	renameNote: (id: string, title: string) => void;
	/** Deleta uma nota e todas as arestas incidentes. Sem efeito quando o id não existe. */
	deleteNote: (id: string) => void;

	// ---- arestas ----
	/** Adiciona aresta entre dois nós. Idempotente por (sourceId, targetId, relation). */
	addEdge: (input: Omit<KnowledgeEdge, "id" | "createdAt"> & { id?: string }) => KnowledgeEdge;
	/** Remove aresta por id. No-op quando não existe. */
	removeEdge: (id: string) => void;

	// ---- consultas ----
	/** Arestas que apontam para `noteId` (quem linka esta nota). */
	backlinks: (noteId: string) => KnowledgeEdge[];
	/** Nós de destino das arestas de saída de `noteId`. */
	outgoing: (noteId: string) => KnowledgeNode[];
	/** Busca notas por título (contém, case-insensitive) e/ou tags. */
	search: (query: { title?: string; tags?: string[] }) => KnowledgeNode[];

	// ---- exportação ----
	/** Exporta todas as notas como Markdown (uma seção por nota + backlinks). */
	exportMarkdown: () => string;
}

export const createTeiaVaultStore = () =>
	createStore<TeiaVaultStore>()((set, get) => ({
		nodes: [],
		edges: [],

		createNote: input => {
			const id = input.id ?? newId();
			const existing = get().nodes.find(node => node.id === id);
			if (existing) return existing;

			const node: KnowledgeNode = {
				id,
				title: input.title,
				type: input.type ?? "note",
				body: input.body ?? "",
				path: input.path,
				tags: ensureTags(input.tags),
				confidence: input.confidence ?? null,
				trust: input.trust ?? "UNVERIFIED",
				provenance: input.provenance ?? "USER_CREATED",
				sourceFile: input.sourceFile,
				sourceLine: input.sourceLine ?? null,
				sourceSession: input.sourceSession,
				extractedAt: input.extractedAt,
				parserVersion: input.parserVersion,
				confidenceLevel: input.confidenceLevel,
				approvedBy: input.approvedBy,
				approvedAt: input.approvedAt,
				createdAt: now(),
				updatedAt: now(),
			};
			set(state => ({ nodes: sortNodes([...state.nodes, node]) }));
			return node;
		},

		readNote: id => get().nodes.find(node => node.id === id),

		editNote: (id, patch) => {
			set(state => {
				const idx = state.nodes.findIndex(node => node.id === id);
				if (idx === -1) return state;
				const updated: KnowledgeNode = {
					...state.nodes[idx],
					...patch,
					id,
					createdAt: state.nodes[idx].createdAt,
					updatedAt: now(),
				};
				const next = [...state.nodes];
				next[idx] = updated;
				return { nodes: sortNodes(next) };
			});
		},

		saveNote: note => {
			set(state => {
				const idx = state.nodes.findIndex(node => node.id === note.id);
				const normalized: KnowledgeNode = {
					...note,
					updatedAt: now(),
					createdAt: idx === -1 ? now() : state.nodes[idx].createdAt,
				};
				if (idx === -1) {
					return { nodes: sortNodes([...state.nodes, normalized]) };
				}
				const next = [...state.nodes];
				next[idx] = normalized;
				return { nodes: sortNodes(next) };
			});
		},

		renameNote: (id, title) => {
			const trimmed = title.trim();
			if (!trimmed) return;
			set(state => {
				const idx = state.nodes.findIndex(node => node.id === id);
				if (idx === -1) return state;
				if (state.nodes[idx].title === trimmed) return state;
				const next = [...state.nodes];
				next[idx] = { ...next[idx], title: trimmed, updatedAt: now() };
				return { nodes: sortNodes(next) };
			});
		},

		deleteNote: id => {
			set(state => {
				if (!state.nodes.some(node => node.id === id)) return state;
				return {
					nodes: state.nodes.filter(node => node.id !== id),
					edges: state.edges.filter(edge => edge.sourceId !== id && edge.targetId !== id),
				};
			});
		},

		addEdge: input => {
			const { sourceId, targetId, relation } = input;
			set(state => {
				const exists = state.edges.some(
					edge => edge.sourceId === sourceId && edge.targetId === targetId && edge.relation === relation,
				);
				if (exists) return state;

				const edge: KnowledgeEdge = {
					id: input.id ?? crypto.randomUUID(),
					sourceId,
					targetId,
					relation,
					confidenceLevel: input.confidenceLevel ?? "EXTRACTED",
					weight: input.weight ?? 1,
					provenance: input.provenance ?? "USER_CREATED",
					confidence: input.confidence ?? null,
					createdAt: now(),
				};
				return { edges: [...state.edges, edge] };
			});
			return get().edges.find(edge => edge.sourceId === sourceId && edge.targetId === targetId && edge.relation === relation)!;
		},

		removeEdge: id => {
			set(state => {
				const exists = state.edges.some(edge => edge.id === id);
				if (!exists) return state;
				return { edges: state.edges.filter(edge => edge.id !== id) };
			});
		},

		backlinks: noteId =>
			get().edges.filter(edge => edge.targetId === noteId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),

		outgoing: noteId => {
			const targetIds = new Set(
				get().edges.filter(edge => edge.sourceId === noteId).map(edge => edge.targetId),
			);
			return get().nodes.filter(node => targetIds.has(node.id));
		},

		search: ({ title, tags }) => {
			const titleLower = title?.toLowerCase();
			const tagSet = tags ? new Set(tags.map(tag => tag.toLowerCase())) : null;
			return get().nodes.filter(node => {
				if (titleLower && !node.title.toLowerCase().includes(titleLower)) return false;
				if (tagSet) {
					const nodeTags = new Set(node.tags.map(tag => tag.toLowerCase()));
					return [...tagSet].every(tag => nodeTags.has(tag));
				}
				return true;
			});
		},

        exportMarkdown: () => {
            const { nodes, backlinks } = get();
			const lines: string[] = [];
			lines.push("# Mente em Teia — Notas");
			lines.push("");
			lines.push(`Total de notas: ${nodes.length}`);
			lines.push("");
			lines.push("---");
			lines.push("");

			for (const node of sortNodes(nodes)) {
				lines.push(`## ${node.title}`);
				lines.push("");
				if (node.type) lines.push(`Tipo: ${node.type}`);
				if (node.tags.length) lines.push(`Tags: ${node.tags.map(tag => `#${tag}`).join(" ")}`);
				if (node.path) lines.push(`Caminho: ${node.path}`);
				lines.push("");
				lines.push(node.body);
				lines.push("");

				const links = backlinks(node.id);
				if (links.length) {
					lines.push("### Ligações de volta");
					lines.push("");
					for (const link of links) {
						const source = nodes.find(n => n.id === link.sourceId);
						if (source) {
							lines.push(`- [[${source.title}]] (${link.relation})`);
						}
					}
					lines.push("");
				}
				lines.push("---");
				lines.push("");
			}

			return lines.join("\n");
		},
	}));

export const useTeiaVaultStore = createTeiaVaultStore;
