/**
 * Buddy Shark — KnowledgeGraphCanvas (Mente em Teia).
 *
 * Visualização de grafo real: nós e arestas desenhados em SVG,
 * com pan, zoom, seleção, foco, reset e diferenciação visual por
 * proveniência (EXTRACTED / INFERRED / USER_CREATED / AI_PROPOSED / IMPORTED).
 *
 * Substitui o KnowledgeGraph.tsx anterior (apenas pills em flex-wrap,
 * que não era um grafo funcional).
 *
 * Sem dependências externas de grafo (D3, cytoscape): SVG puro com React,
 * mantendo o bundle pequeno.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { KnowledgeNode, KnowledgeEdge } from "../../../shared/buddy-contracts";

const MAX_NODES_RENDERED = 200; // virtualização simples para grafos grandes

const PROVENANCE_COLOR: Record<string, string> = {
	EXTRACTED: "#2563eb",   // azul
	INFERRED: "#f59e0b",    // amarelo
	USER_CREATED: "#10b981", // verde
	AI_PROPOSED: "#a855f7",  // roxo
	IMPORTED: "#6b7280",     // cinza
};

// TYPE_COLOR mantido para uso futuro (colorir por tipo de nó)
const TYPE_COLOR: Record<string, string> = {
	note: "#3b82f6",
	concept: "#10b981",
	decision: "#f59e0b",
	project: "#8b5cf6",
	file: "#6b7280",
	symbol: "#ef4444",
	session: "#06b6d4",
	task: "#84cc16",
	source: "#ec4899",
	artifact: "#94a3b8",
};

interface KnowledgeGraphCanvasProps {
	nodes: KnowledgeNode[];
	edges: KnowledgeEdge[];
	onNodeSelect?: (nodeId: string) => void;
}

const DEFAULT_RADIUS = 24;
const LINK_DISTANCE = 120;

function simpleLayout(
	nodes: KnowledgeNode[],
	edges: KnowledgeEdge[],
	width: number,
	height: number,
): Record<string, { x: number; y: number }> {
	// Layout determinístico: força simples com grade inicial.
	const positions: Record<string, { x: number; y: number }> = {};
	const cols = Math.ceil(Math.sqrt(nodes.length)) || 1;
	const cellW = width / cols;
	const cellH = height / cols;

	nodes.forEach((node, i) => {
		const col = i % cols;
		const row = Math.floor(i / cols);
		positions[node.id] = {
			x: col * cellW + cellW / 2,
			y: row * cellH + cellH / 2,
		};
	});

	// Aplicar algumas iterações de força simples para afastar nós conectados muito próximos.
	for (let iter = 0; iter < 30; iter++) {
		const force: Record<string, { x: number; y: number }> = {};
		nodes.forEach((n) => {
			force[n.id] = { x: 0, y: 0 };
		});

		// Repulsão entre todos os nós (amostragem para grafos grandes).
		const sample = nodes.slice(0, MAX_NODES_RENDERED);
		for (let i = 0; i < sample.length; i++) {
			for (let j = i + 1; j < sample.length; j++) {
				const a = positions[sample[i].id];
				const b = positions[sample[j].id];
				const dx = a.x - b.x;
				const dy = a.y - b.y;
				const d = Math.hypot(dx, dy) || 1;
				const f = (80 * 80) / d;
				force[sample[i].id].x += (dx / d) * f;
				force[sample[i].id].y += (dy / d) * f;
				force[sample[j].id].x -= (dx / d) * f;
				force[sample[j].id].y -= (dy / d) * f;
			}
		}

		// Atrativa nas arestas.
		edges.forEach((e) => {
			const a = positions[e.sourceId];
			const b = positions[e.targetId];
			if (!a || !b) return;
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const d = Math.hypot(dx, dy) || 1;
			const f = ((d - LINK_DISTANCE) * 0.05);
			a.x += dx * f;
			a.y += dy * f;
			b.x -= dx * f;
			b.y -= dy * f;
		});

		// Centralizar e limitar.
		nodes.forEach((n) => {
			const p = positions[n.id];
			p.x = Math.min(Math.max(p.x, DEFAULT_RADIUS), width - DEFAULT_RADIUS);
			p.y = Math.min(Math.max(p.y, DEFAULT_RADIUS), height - DEFAULT_RADIUS);
		});
	}

	return positions;
}

export function KnowledgeGraphCanvas({
	nodes,
	edges,
	onNodeSelect,
}: KnowledgeGraphCanvasProps) {
	const t = useT();
	const svgRef = useRef<SVGSVGElement>(null);
	const [scale, setScale] = useState(1);
	const [offset, setOffset] = useState({ x: 0, y: 0 });
	const [selectedNode, setSelectedNode] = useState<string | null>(null);
	const [isPanning, setIsPanning] = useState(false);
	const [lastMouse, setLastMouse] = useState({ x: 0, y: 0 });
	const [mounted, setMounted] = useState(false);

	// Pausar render quando não montado/visível (useVisibilitySensor simples via mounted).
	useEffect(() => {
		setMounted(true);
		return () => {
			setMounted(false);
		};
	}, []);

	const displayNodes = mounted ? nodes.slice(0, MAX_NODES_RENDERED) : [];
	const displayEdges = edges.filter(
		(e) =>
			displayNodes.some((n) => n.id === e.sourceId) &&
			displayNodes.some((n) => n.id === e.targetId),
	);

	const width = 600;
	const height = 400;

	const positions = useCallback(() => {
		return simpleLayout(displayNodes, displayEdges, width, height);
	}, [displayNodes, displayEdges, width, height]);

	const pos = positions();

	const handleWheel = useCallback(
		(event: React.WheelEvent<SVGSVGElement>) => {
			event.preventDefault();
			const delta = -event.deltaY * 0.001;
			const newScale = Math.min(Math.max(scale + delta, 0.3), 3);
			const rect = svgRef.current?.getBoundingClientRect();
			if (!rect) return;
			const mx = event.clientX - rect.left;
			const my = event.clientY - rect.top;
			const zoomCenterX = (mx - offset.x) / scale;
			const zoomCenterY = (my - offset.y) / scale;
			setScale(newScale);
			setOffset({
				x: mx - zoomCenterX * newScale,
				y: my - zoomCenterY * newScale,
			});
		},
		[scale, offset.x, offset.y],
	);

	const handleSvgMouseDown = useCallback(
		(event: React.MouseEvent<SVGSVGElement>) => {
			if (event.button === 0) {
				setIsPanning(true);
				setLastMouse({ x: event.clientX, y: event.clientY });
			}
		},
		[],
	);

	useEffect(() => {
		if (!isPanning) return;
		const move = (event: MouseEvent) => {
			setOffset((o) => ({
				x: o.x + event.clientX - lastMouse.x,
				y: o.y + event.clientY - lastMouse.y,
			}));
			setLastMouse({ x: event.clientX, y: event.clientY });
		};
		window.addEventListener("mousemove", move);
		return () => window.removeEventListener("mousemove", move);
	}, [isPanning, lastMouse.x, lastMouse.y]);

	const handleMouseUp = useCallback(() => {
		setIsPanning(false);
	}, []);

	const handleZoomIn = useCallback(() => setScale((s) => Math.min(s + 0.3, 3)), []);
	const handleZoomOut = useCallback(() => setScale((s) => Math.max(s - 0.3, 0.3)), []);
	const handleReset = useCallback(() => {
		setScale(1);
		setOffset({ x: 0, y: 0 });
		setSelectedNode(null);
	}, []);

	const handleNodeClick = useCallback(
		(event: React.MouseEvent, nodeId: string) => {
			event.stopPropagation();
			setSelectedNode(nodeId);
			onNodeSelect?.(nodeId);
		},
		[onNodeSelect],
	);

	const handleBackgroundClick = useCallback(() => {
		setSelectedNode(null);
	}, []);

	const selectedProvenance = selectedNode
		? displayNodes.find((n) => n.id === selectedNode)?.provenance
		: null;

	return (
		<section
			className={cx(
				"omsk-knowledge-graph border border-[var(--omsk-border)] rounded-lg bg-[var(--omsk-bg)] overflow-hidden flex flex-col h-full",
			)}
		>
			<div className="flex items-center justify-between px-3 py-2 border-b border-[var(--omsk-border-muted)] bg-[var(--omsk-muted)]/30">
				<div className="text-sm font-medium">{t("knowledgeGraph.title") || "Grafo do Conhecimento"}</div>
				<div className="flex items-center gap-2">
					<button
						onClick={handleZoomOut}
						className="px-2 py-1 text-xs border border-[var(--omsk-border)] rounded"
					>
						−
					</button>
					<button
						onClick={handleReset}
						className="px-2 py-1 text-xs border border-[var(--omsk-border)] rounded"
					>
						Reset
					</button>
					<button
						onClick={handleZoomIn}
						className="px-2 py-1 text-xs border border-[var(--omsk-border)] rounded"
					>
						+
					</button>
				</div>
			</div>

			<div className="flex-1 relative" style={{ cursor: isPanning ? "grabbing" : "default" }}>
				<svg
					ref={svgRef}
					width={width}
					height={height}
					style={{
						transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
						transformOrigin: "0 0",
					}}
					onWheel={handleWheel}
					onMouseDown={handleSvgMouseDown}
					onMouseUp={handleMouseUp}
					onMouseLeave={handleMouseUp}
					onClick={handleBackgroundClick}
				>
					<defs>
						<marker
							id="arrowhead"
							markerWidth="10"
							markerHeight="7"
							markerUnits="strokeWidth"
							refX="9"
							refY="3.5"
							orient="auto"
						>
							<polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
						</marker>
					</defs>

					{/* Arestas */} {displayEdges.map((edge) => {
						const s = pos[edge.sourceId];
						const tg = pos[edge.targetId];
						if (!s || !tg) return null;
						const edgeColor = PROVENANCE_COLOR[edge.provenance] ?? "#94a3b8";
						return (
							<line
								key={edge.id}
								x1={s.x}
								y1={s.y}
								x2={tg.x}
								y2={tg.y}
								stroke={edgeColor}
								strokeWidth={Math.max(1, edge.weight * 2)}
								opacity={0.5}
								markerEnd="url(#arrowhead)"
								style={{ cursor: "pointer" }}
							/>
						);
					})}

					{/* Nós */} {displayNodes.map((node) => {
						const p = pos[node.id];
						if (!p) return null;
						const isSelected = selectedNode === node.id;
						const nodeColor = PROVENANCE_COLOR[node.provenance] ?? "#6b7280";
						return (
							<g
								key={node.id}
								onClick={(e) => handleNodeClick(e, node.id)}
								style={{ cursor: "pointer" }}
								transform={`translate(${p.x}, ${p.y})`}
							>
								<circle
									r={DEFAULT_RADIUS}
									fill={nodeColor}
									opacity={isSelected ? 1 : 0.85}
									stroke={isSelected ? "#ffffff" : "none"}
									strokeWidth={3}
								/>
								<text
									x={0}
									y={4}
									textAnchor="middle"
									fontSize="10"
									fill="#ffffff"
									fontWeight={600}
									pointerEvents="none"
								>
									{node.title.slice(0, 14)}{node.title.length > 14 ? "…" : ""}
								</text>
								<text
									x={0}
									y={18}
									textAnchor="middle"
									fontSize="8"
									fill="rgba(255,255,255,0.8)"
									pointerEvents="none"
								>
									{node.type}
								</text>
							</g>
						);
					})}
				</svg>
			</div>

			{selectedNode && (
				<div className="border-t border-[var(--omsk-border-muted)] bg-[var(--omsk-bg)]/50 p-3 overflow-y-auto max-h-[40%]">
					<div className="flex items-center gap-2 mb-1">
						<span
							className={`w-2 h-2 rounded-full ${PROVENANCE_COLOR[selectedProvenance ?? "IMPORTED"] ?? "#6b7280"}`}
						/>
						<span className="text-sm font-medium">
							{displayNodes.find((n) => n.id === selectedNode)?.title ?? ""}
						</span>
					</div>
					<div className="text-xs text-[var(--omsk-text-secondary)] mb-1">
						Tipo:
						{" "}
						{displayNodes.find((n) => n.id === selectedNode)?.type ?? ""}
						&nbsp;|&nbsp; Proveniência:
						{" "}
						{selectedProvenance ?? ""}
					</div>
					<div className="text-xs text-[var(--omsk-text-muted)]">
						Fonte:
						{" "}
						{displayNodes.find((n) => n.id === selectedNode)?.sourceFile ?? "—"}
						{" "}
						{displayNodes.find((n) => n.id === selectedNode)?.sourceLine != null
							? `:${displayNodes.find((n) => n.id === selectedNode)?.sourceLine}`
							: ""}
						&nbsp;|&nbsp;
						Sessão:
						{" "}
						{displayNodes.find((n) => n.id === selectedNode)?.sourceSession ?? "—"}
					</div>
					<button
						onClick={handleReset}
						className="mt-2 text-xs text-[var(--omsk-link, #2563eb)] underline"
					>
						Limpar seleção
					</button>
				</div>
			)}
		</section>
	);
}

export default KnowledgeGraphCanvas;
