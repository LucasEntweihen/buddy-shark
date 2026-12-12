/**
 * Mente em Teia (Web of Mind) — Graphify-inspired mind web visualization.
 *
 * Obsidian-like interactive node inspection with force-directed graph layout,
 * community detection, node linking, and full-text search across the knowledge
 * graph of project decisions, symbols, files, tests, errors, and fixes.
 */

import { AlertCircle, ChevronDown, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut, Share2, Link, Layers, Palette, Info, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RpcTeiaEdgeInfo, RpcTeiaNodeInfo } from "../../../shared/rpc-types";
import { computeCommunities, TEIA_KIND_COLORS } from "../shark/TeiaGraphCanvas";
import { Badge, Button, Input } from "../common";
import { useT } from "../../lib/i18n";
import { cx } from "../../lib/format";

interface SimNode {
	id: string;
	kind: string;
	name: string;
	x: number;
	y: number;
	vx: number;
	vy: number;
	degree: number;
	community: number;
	radius: number;
	fixed: boolean;
}

interface SimEdge {
	source: string;
	target: string;
	relation: string;
	confidence: number;
}

const COMMUNITY_PALETTE = [
	"#38BDF8",
	"#A855F7",
	"#10B981",
	"#F59E0B",
	"#F43F5E",
	"#22D3EE",
	"#84CC16",
	"#FB923C",
	"#E879F9",
	"#60A5FA",
];

const NODE_RADIUS = 8;
const FORCE_STRENGTH = 0.05;
const LINK_STRENGTH = 0.1;
const CENTER_STRENGTH = 0.02;

const NODE_KIND_ICONS: Record<string, string> = {
	file: "📄",
	symbol: "🔣",
	decision: "⚖️",
	task: "✅",
	test: "🧪",
	evidence: "🔍",
	fix: "🔧",
};

export function MindWebGraph({ nodes, edges }: { nodes: RpcTeiaNodeInfo[]; edges: RpcTeiaEdgeInfo[] }) {
	const [selectedNode, setSelectedNode] = useState<RpcTeiaNodeInfo | null>(null);
	const [query, setQuery] = useState("");
	const [colorMode, setColorMode] = useState<"kind" | "community">("kind");
	const [simulationRunning, setSimulationRunning] = useState(true);
	const [showInspect, setShowInspect] = useState(false);

	const canvasRef = useRef<HTMLCanvasElement>(null);
	const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
	const simNodesRef = useRef<SimNode[]>([]);
	const simEdgesRef = useRef<SimEdge[]>([]);
	const animRef = useRef<number | null>(null);

	const { communities, degrees, communityCount } = computeCommunities(nodes, edges);

	const nodesData = useMemo(() => {
		return nodes.map((n) => {
			const degree = degrees.get(n.id) ?? 0;
			return {
				id: n.id,
				kind: n.kind,
				name: n.name,
				x: Math.random() * 600 + 50,
				y: Math.random() * 400 + 50,
				vx: 0,
				vy: 0,
				degree,
				community: communities.get(n.id) ?? 0,
				radius: NODE_RADIUS + Math.min(degree * 1.5, 20),
				fixed: false,
			};
		});
	}, [nodes, degrees, communities]);

	const edgesData = useMemo(() => {
		return edges.map((e) => ({
			source: e.sourceId,
			target: e.targetId,
			relation: e.relation,
			confidence: e.confidence || 1,
		}));
	}, [edges]);

	simNodesRef.current = nodesData;
	simEdgesRef.current = edgesData;

	function draw(ctx: CanvasRenderingContext2D, nodes: SimNode[], edges: SimEdge[], selectedId: string | null, colorMode: "kind" | "community") {
		if (!ctx) return;
		ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height);

		// Draw edges
		for (const e of edges) {
			const a = nodes.find((n) => n.id === e.source);
			const b = nodes.find((n) => n.id === e.target);
			if (!a || !b) continue;
			ctx.beginPath();
			ctx.moveTo(a.x, a.y);
			ctx.lineTo(b.x, b.y);
			ctx.strokeStyle = "rgba(100, 116, 139, 0.3)";
			ctx.lineWidth = 0.5 + e.confidence * 1.5;
			ctx.stroke();
		}

		// Draw nodes
		for (const n of nodes) {
			ctx.beginPath();
			ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
			ctx.fillStyle = colorMode === "community" ? COMMUNITY_PALETTE[n.community % COMMUNITY_PALETTE.length] : TEIA_KIND_COLORS[n.kind] ?? "#94A3B8";
			ctx.fill();
			ctx.strokeStyle = selectedId === n.id ? "var(--omsk-accent)" : "rgba(255,255,255,0.8)";
			ctx.lineWidth = 2;
			ctx.stroke();
		}
	}

	// Initial simulation
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctxRef.current = ctx;

		canvas.width = canvas.clientWidth || 600;
		canvas.height = canvas.clientHeight || 400;

		const nodes = simNodesRef.current;
		const edges = simEdgesRef.current;

		// Run simulation steps
		for (let step = 0; step < 60; step++) {
			// Repulsion
			for (let i = 0; i < nodes.length; i++) {
				for (let j = i + 1; j < nodes.length; j++) {
					const a = nodes[i];
					const b = nodes[j];
					const dx = a.x - b.x;
					const dy = a.y - b.y;
					const dist = Math.hypot(dx, dy) || 1;
					const f = FORCE_STRENGTH / dist;
					a.vx += dx * f;
					a.vy += dy * f;
					b.vx -= dx * f;
					b.vy -= dy * f;
				}
			}

			// Attraction
			for (const e of edges) {
				const a = nodes.find((n) => n.id === e.source);
				const b = nodes.find((n) => n.id === e.target);
				if (!a || !b) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const dist = Math.hypot(dx, dy) || 1;
				const f = LINK_STRENGTH * dist;
				a.vx += dx * f * 0.05;
				a.vy += dy * f * 0.05;
				b.vx -= dx * f * 0.05;
				b.vy -= dy * f * 0.05;
			}

			const cx = canvas.width / 2;
			const cy = canvas.height / 2;
			for (const n of nodes) {
				n.vx += (cx - n.x) * CENTER_STRENGTH;
				n.vy += (cy - n.y) * CENTER_STRENGTH;
				n.vx *= 0.9;
				n.vy *= 0.9;
				n.x += n.vx;
				n.y += n.vy;
			}
		}

		draw(ctx, nodes, edges, selectedNode ? selectedNode.id : null, colorMode);
	}, [nodes, edges, selectedNode?.id, colorMode, canvasRef.current?.width, canvasRef.current?.height]);

	// Continuous animation loop
	useEffect(() => {
		if (!simulationRunning) return;
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctxRef.current = ctx;

		animRef.current = requestAnimationFrame(() => loop(ctx, canvas));

		function loop(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
			const nodes = simNodesRef.current;
			const edges = simEdgesRef.current;

			for (let i = 0; i < nodes.length; i++) {
				for (let j = i + 1; j < nodes.length; j++) {
					const a = nodes[i];
					const b = nodes[j];
					const dx = a.x - b.x;
					const dy = a.y - b.y;
					const dist = Math.hypot(dx, dy) || 1;
					const f = (FORCE_STRENGTH * 0.5) / dist;
					a.vx += dx * f;
					a.vy += dy * f;
					b.vx -= dx * f;
					b.vy -= dy * f;
				}
			}

			for (const e of edges) {
				const a = nodes.find((n) => n.id === e.source);
				const b = nodes.find((n) => n.id === e.target);
				if (!a || !b) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const dist = Math.hypot(dx, dy) || 1;
				const f = LINK_STRENGTH * dist * 0.03;
				a.vx += dx * f;
				a.vy += dy * f;
				b.vx -= dx * f;
				b.vy -= dy * f;
			}

			const cx = canvas.width / 2;
			const cy = canvas.height / 2;
			for (const n of nodes) {
				n.vx += (cx - n.x) * (CENTER_STRENGTH * 0.5);
				n.vy += (cy - n.y) * (CENTER_STRENGTH * 0.5);
				n.vx *= 0.92;
				n.vy *= 0.92;
				n.x += n.vx;
				n.y += n.vy;
			}

			draw(ctx, nodes, edges, selectedNode ? selectedNode.id : null, colorMode);
			animRef.current = requestAnimationFrame(() => loop(ctx, canvas));
		};

		return () => {
			if (animRef.current) cancelAnimationFrame(animRef.current);
		};
	}, [simulationRunning, selectedNode?.id, colorMode, canvasRef.current?.width, canvasRef.current?.height]);

	const filteredNodes = useMemo(() => {
		if (!query.trim()) return simNodesRef.current;
		const q = query.toLowerCase();
		return simNodesRef.current.filter((n) => n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
	}, [nodesData, query]);

	const filteredEdgeIds = useMemo(() => {
		const nodeIds = new Set(filteredNodes.map((n) => n.id));
		return simEdgesRef.current.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
	}, [filteredNodes, simEdgesRef.current]);

	return (
		<div className="flex h-full w-full bg-[var(--omsk-bg)]">
			{/* Left: Graph canvas */}
			<div className="flex-1 relative bg-[var(--omsk-bg-secondary)] border-r border-[var(--omsk-border-muted)] overflow-hidden">
				<canvas ref={canvasRef} className="w-full h-full cursor-grab active:cursor-grabbing" style={{ touchAction: "none" }} />
				{/* Controls */}
				<div className="absolute top-4 left-4 z-10 flex gap-1 bg-[var(--omsk-bg-secondary)]/90 backdrop-blur p-2 rounded-lg border border-[var(--omsk-border)]">
					<Button variant="ghost" size="sm" onClick={() => setSimulationRunning((s) => !s)}>
						{simulationRunning ? <Pause size={12} /> : <Play size={12} />}
					</Button>
					<Button variant="ghost" size="sm" onClick={() => setColorMode((c) => (c === "kind" ? "community" : "kind"))}>
						{colorMode === "kind" ? <Layers size={12} /> : <Palette size={12} />}
					</Button>
					<Button variant="ghost" size="sm" onClick={() => setShowInspect((s) => !s)}>
						<Info size={12} />
					</Button>
				</div>
				{/* Search */}
				<div className="absolute top-4 right-4 z-10">
					<Input
						placeholder="Search mind web…"
						value={query}
						onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
						className="w-48 text-omsk-xs"
					/>
				</div>
				{/* Stats */}
				<div className="absolute bottom-4 left-4 z-10 text-[var(--omsk-text-muted)] text-[var(--omsk-xs)]">
					<div>{filteredNodes.length} nodes</div>
					<div>{filteredEdgeIds.length} edges</div>
					<div>{communityCount} communities</div>
				</div>
			</div>

			{/* Right: Node inspector */}
			{selectedNode && showInspect && (
				<div className="w-96 bg-[var(--omsk-bg-secondary)] border-l border-[var(--omsk-border)] p-4 overflow-y-auto">
					<h3 className="text-omsk-sm font-semibold text-[var(--omsk-text)] mb-3">Node Details</h3>
					<div className="space-y-3">
						<div className="flex items-start gap-3">
							<div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: nodeColor(selectedNode), color: "white" }}>
								<span className="text-[var(--omsk-text)] text-[var(--omsk-xs)] font-bold">{nodeKindIcon(selectedNode.kind)}</span>
							</div>
							<div className="flex-1">
								<div className="font-semibold text-[var(--omsk-text)]">{selectedNode.name}</div>
								<div className="text-[var(--omsk-text-muted)] text-[var(--omsk-xs)]">{selectedNode.id}</div>
								<div className="mt-1 flex gap-1">
									<Badge variant="muted">{selectedNode.kind}</Badge>
								</div>
							</div>
						</div>
						<div className="flex items-center gap-2 mt-3">
							<span className="text-[var(--omsk-text-muted)] text-[var(--omsk-xs)]">Community:</span>
							<span className="px-2 py-0.5 rounded text-[var(--omsk-xs)] font-mono" style={{ backgroundColor: "rgba(0,0,0,0.05)" }}>
								{selectedNode.kind}
							</span>
						</div>
						<div className="flex items-center gap-2 mt-2">
							<span className="text-[var(--omsk-text-muted)] text-[var(--omsk-xs)]">Connections:</span>
							<span className="px-2 py-0.5 rounded text-[var(--omsk-xs)] font-mono" style={{ backgroundColor: "rgba(0,0,0,0.05)" }}>
								{filteredEdgeIds.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id).length}
							</span>
						</div>
						<div className="mt-4">
							<button
								onClick={() => {
									navigator.clipboard.writeText(selectedNode.id);
									setShowInspect(false);
								}}
								className="text-[var(--omsk-accent)] text-[var(--omsk-xs)] underline hover:underline"
							>
								Copy Node ID
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function nodeKindIcon(kind: string): string {
	switch (kind) {
		case "file": return "📄";
		case "symbol": return "🔣";
		case "decision": return "⚖️";
		case "task": return "✅";
		case "test": return "🧪";
		case "evidence": return "🔍";
		case "fix": return "🔧";
		default: return "📎";
	}
}

function nodeColor(node: { kind: string }): string {
	return TEIA_KIND_COLORS[node.kind] ?? "#94A3B8";
}