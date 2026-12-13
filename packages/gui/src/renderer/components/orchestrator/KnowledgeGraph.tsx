/**
 * KnowledgeGraph — visualização do grafo de conhecimento da Mente em Teia.
 *
 * Exibe nós e arestas do projeto com proveniência (EXTRACTED/INFERRED),
 * permitindo navegar relações entre arquivos, símbolos, sessões e notas.
 * Nunca trata o grafo como verdade absoluta — permite inspecionar a fonte.
 */
import { useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { type KnowledgeNode, type KnowledgeEdge } from "../../../shared/buddy-contracts";

interface KnowledgeGraphProps {
	nodes: KnowledgeNode[];
	edges: KnowledgeEdge[];
	onNodeSelect?: (nodeId: string) => void;
}

const nodeColor: Record<string, string> = {
	note: "bg-[var(--omsk-accent)]",
	concept: "bg-[var(--omsk-success)]",
	decision: "bg-[var(--omsk-warning)]",
	project: "bg-[var(--omsk-link)]",
	file: "bg-[var(--omsk-muted)]",
	symbol: "bg-[var(--omsk-error)]",
	session: "bg-[var(--omsk-bg-primary)]",
	task: "bg-[var(--omsk-accent-dim)]",
	source: "bg-[var(--omsk-text-secondary)]",
	artifact: "bg-[var(--omsk-bg)]",
};

export function KnowledgeGraph({
	nodes,
	edges,
	onNodeSelect,
}: KnowledgeGraphProps) {
	const t = useT();
	const [selectedNode, setSelectedNode] = useState<string | null>(null);

	return (
		<section className="omsk-knowledge-graph border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full">
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<h3 className="font-semibold text-[var(--omsk-text)]">{t("graph.title")}</h3>
				<span className="text-[var(--omsk-dim)] text-[10px] font-mono">
					{nodes.length} nós · {edges.length} relações
				</span>
			</div>
			<div className="flex-1 relative">
				<div className="absolute inset-0 flex items-center justify-center p-4">
					<div className="flex flex-wrap gap-2 max-w-full">
						{nodes.map((node) => {
							const isSelected = selectedNode === node.id;
							return (
								<div
									key={node.id}
									onClick={() => {
										setSelectedNode(node.id);
										onNodeSelect?.(node.id);
									}}
									className={cx(
										"relative group cursor-pointer",
										"rounded-full border px-3 py-1 text-xs font-mono transition-all",
										isSelected
											? "border-[var(--omsk-accent)] ring-2 ring-[var(--omsk-accent)]/50"
											: "border-[var(--omsk-border-muted)] hover:border-[var(--omsk-accent)]",
										nodeColor[node.type] || "bg-[var(--omsk-bg)]",
									)}
								>
									<span className="truncate max-w-[120px]">
										{node.title}
									</span>
									{isSelected && (
										<div className="absolute -top-2 -right-2 w-2 h-2 rounded-full bg-[var(--omsk-accent)]" />
									)}
								</div>
							);
						})}
					</div>
				</div>
			</div>
			{selectedNode && (
				<div className="border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)]/50 p-3">
					<h4 className="font-medium text-[var(--omsk-text)] text-sm mb-2">
						{t("graph.nodeDetails")}
					</h4>
					<div className="flex flex-wrap gap-2">
						{nodes
							.find((n) => n.id === selectedNode)
							?.tags.map((tag) => (
								<span
									key={tag}
									className="text-[var(--omsk-dim)] text-[10px] border border-[var(--omsk-border-muted)] rounded px-1.5 py-0.5"
								>
									#{tag}
								</span>
							))}
					</div>
					<div className="mt-2 text-xs text-[var(--omsk-text-secondary)]">
						{t("graph.edgesCount", { count: edges.filter((e) => e.sourceId === selectedNode || e.targetId === selectedNode).length })}
					</div>
				</div>
			)}
			{!selectedNode && (
				<div className="border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)]/50 p-3 text-center">
					<p className="text-[var(--omsk-text-secondary)] text-sm">
						{t("graph.selectNode")}
					</p>
				</div>
			)}
		</section>
	);
}
