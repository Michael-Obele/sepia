<script lang="ts">
	import { goto } from '$app/navigation';
	import { Chart, Link, Layer, Tooltip } from 'layerchart';
	import { ForceSimulation } from 'layerchart/force';
	import { curveLinear } from 'd3-shape';
	import type { Force, Simulation } from 'd3-force';
	import { cls } from '@layerstack/tailwind';
	import { clamp } from '@layerstack/utils';
	import { untrack } from 'svelte';

	import { movable } from '$lib/actions/movable';
	import GraphControls from '$lib/components/graph-controls.svelte';
	import { importancePct } from '$lib/format.js';
	import { nodeRadius } from './palette';
	import type { GraphEdge, SimLink, SimNode } from './types';

	let {
		edges,
		allNodes,
		visibleNodes,
		visibleLinks,
		simForces,
		simData,
		onResize,
		nodeColor,
		sticky
	}: {
		edges: GraphEdge[];
		allNodes: SimNode[];
		visibleNodes: SimNode[];
		visibleLinks: SimLink[];
		simForces: Record<string, Force<SimNode, SimLink>>;
		simData: { nodes: SimNode[]; links: SimLink[] };
		onResize: (e: { width: number; height: number }) => void;
		nodeColor: (type: string) => string;
		sticky: boolean;
	} = $props();

	let hoveredId = $state<string | null>(null);
	/** Hovered EDGE, whose relation type is drawn on the line while hovered. */
	let hoveredEdgeId = $state<string | null>(null);
	let dragging = $state(false);
	let moved = $state(false);

	// Captured from ForceSimulation's onStart so pins can be released later.
	let sim: Simulation<SimNode, SimLink> | undefined;
	let pinnedCount = $state(0);

	// Node id to importance, so an edge can trim itself to the target's radius.
	const nodeImportance = $derived.by(() => {
		const map = new Map<string, number>();
		for (const node of allNodes) map.set(node.id, node.importance);
		return map;
	});

	// Neighbours of the hovered node, from the original string-ended edges.
	const neighborIds = $derived.by(() => {
		if (!hoveredId) return new Set<string>();
		const set = new Set<string>([hoveredId]);
		for (const edge of edges) {
			if (edge.source === hoveredId) set.add(edge.target);
			if (edge.target === hoveredId) set.add(edge.source);
		}
		return set;
	});

	// Past this many nodes, labels follow the pointer instead of piling up.
	const LABEL_LIMIT = 60;
	const labelAll = $derived(visibleNodes.length <= LABEL_LIMIT);
	function showLabel(id: string): boolean {
		return hoveredId === null ? labelAll : neighborIds.has(id);
	}

	function countPins() {
		pinnedCount = allNodes.filter((node) => node.fx != null).length;
	}

	function setPinned(node: SimNode, pinned: boolean) {
		if (pinned) {
			node.fx = node.x;
			node.fy = node.y;
		} else {
			delete node.fx;
			delete node.fy;
		}
		countPins();
	}

	function releasePins() {
		for (const node of allNodes) {
			delete node.fx;
			delete node.fy;
		}
		pinnedCount = 0;
		sim?.alpha(1).restart();
	}

	// Turning sticky off must free what it pinned. untrack keeps graph data
	// changes from re-triggering this effect.
	$effect(() => {
		if (!sticky) untrack(releasePins);
	});

	function togglePinned(node: SimNode, simulation: Simulation<SimNode, SimLink>) {
		setPinned(node, node.fx == null);
		simulation.alpha(1).restart();
	}

	/** Keyboard parity for the pointer-only node interactions. */
	function onNodeKeydown(
		event: KeyboardEvent,
		node: SimNode,
		simulation: Simulation<SimNode, SimLink>
	) {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			goto(`/app/entities/${node.id}`);
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			togglePinned(node, simulation);
		}
	}
</script>

<div class="relative">
	<Chart
		transform={{
			mode: 'canvas',
			scrollMode: 'scale',
			scaleExtent: [0.2, 4],
			motion: { type: 'tween', duration: 300 }
		}}
		clip
		height={640}
		class="max-h-[80vh] min-h-100"
		{onResize}
	>
		{#snippet children({ context })}
			<Layer>
				<!-- Relations are directed, so every edge carries an arrowhead. -->
				<defs>
					<marker
						id="edge-arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="4"
						markerHeight="4"
						orient="auto-start-reverse"
					>
						<path d="M 0 0 L 10 5 L 0 10 z" class="fill-muted-foreground/60" />
					</marker>
				</defs>
				<ForceSimulation forces={simForces} data={simData} onStart={(e) => (sim = e.simulation)}>
					{#snippet children({ nodes, simulation, linkPositions })}
						{#each visibleLinks as link, i (link.id)}
							{@const pos = linkPositions[i]}
							{@const src = typeof link.source === 'object' ? link.source.id : link.source}
							{@const tgt = typeof link.target === 'object' ? link.target.id : link.target}
							{@const connected = hoveredId === null || src === hoveredId || tgt === hoveredId}
							{@const edgeHovered = hoveredEdgeId === link.id}
							<!--
								The line is trimmed to the target's radius, otherwise the arrowhead
								would sit under the node circle. Stroke weight carries `weight`.
							-->
							{@const dx = pos.x2 - pos.x1}
							{@const dy = pos.y2 - pos.y1}
							{@const len = Math.hypot(dx, dy) || 1}
							{@const trim = nodeRadius({ importance: nodeImportance.get(String(tgt)) }) + 6}
							<Link
								data={link}
								x1={pos.x1}
								y1={pos.y1}
								x2={pos.x2 - (dx / len) * trim}
								y2={pos.y2 - (dy / len) * trim}
								curve={curveLinear}
								stroke-width={0.8 + link.weight * 1.6}
								marker-end="url(#edge-arrow)"
								onpointerenter={() => (hoveredEdgeId = link.id)}
								onpointerleave={() => (hoveredEdgeId = null)}
								class={cls(
									'cursor-pointer transition-opacity',
									edgeHovered ? 'stroke-primary' : 'stroke-muted-foreground/30',
									hoveredId !== null && !connected && 'opacity-15'
								)}
							/>
							{#if edgeHovered}
								<text
									x={(pos.x1 + pos.x2) / 2}
									y={(pos.y1 + pos.y2) / 2 - 5}
									text-anchor="middle"
									class="pointer-events-none fill-foreground text-xs"
								>
									{link.label}
								</text>
							{/if}
						{/each}
						{#each nodes as node, i (node.id)}
							{@const thisNode = simulation.nodes()[i]}
							{@const dimmed = hoveredId !== null && !neighborIds.has(node.id)}
							<circle
								cx={node.x}
								cy={node.y}
								r={nodeRadius(node)}
								role="link"
								tabindex="0"
								aria-label={`${node.label} (${node.type})`}
								onkeydown={(e) => onNodeKeydown(e, thisNode, simulation)}
								use:movable={{
									onMoveStart: () => {
										context.tooltip.hide();
										dragging = true;
										moved = false;
									},
									onMove: (e) => {
										moved = true;
										thisNode.fx = clamp(
											(thisNode.fx ?? thisNode.x ?? 0) + e.detail.dx,
											0,
											context.width
										);
										thisNode.fy = clamp(
											(thisNode.fy ?? thisNode.y ?? 0) + e.detail.dy,
											0,
											context.height
										);
										simulation.alpha(1).restart();
									},
									onMoveEnd: () => {
										dragging = false;
										if (!sticky) {
											delete thisNode.fx;
											delete thisNode.fy;
											simulation.alpha(1).restart();
										}
										countPins();
									}
								}}
								onclick={(e) => {
									if (moved) return;
									// A pinned node is the surprising state, so clicking one frees it.
									// Shift-click pins; a free node opens its entity page.
									if (thisNode.fx != null) {
										setPinned(thisNode, false);
										simulation.alpha(1).restart();
									} else if (e.shiftKey) {
										setPinned(thisNode, true);
									} else {
										goto(`/app/entities/${node.id}`);
									}
								}}
								onpointerenter={() => (hoveredId = node.id)}
								onpointerleave={() => {
									hoveredId = null;
									context.tooltip.hide();
								}}
								onpointermove={(e) => !dragging && context.tooltip.show(e, node)}
								class={cls(
									'node cursor-grab transition-opacity select-none',
									dimmed && 'opacity-20'
								)}
								fill={nodeColor(node.type)}
								stroke="var(--background)"
								stroke-width={2}
							/>
							{#if showLabel(node.id)}
								<text
									x={node.x}
									y={(node.y ?? 0) + nodeRadius(node) + 12}
									text-anchor="middle"
									class={cls(
										'pointer-events-none fill-muted-foreground/80 text-xs transition-opacity select-none',
										dimmed && 'opacity-20'
									)}
								>
									{node.label}
								</text>
							{/if}
						{/each}
					{/snippet}
				</ForceSimulation>
			</Layer>

			<GraphControls />

			<Tooltip.Root>
				{#snippet children({ data })}
					<Tooltip.Header>{data.label}</Tooltip.Header>
					<Tooltip.List>
						<Tooltip.Item label="Type" value={data.type} />
						<Tooltip.Item
							label="Importance"
							value={importancePct(data.importance)}
							format="integer"
						/>
					</Tooltip.List>
				{/snippet}
			</Tooltip.Root>
		{/snippet}
	</Chart>
</div>

<style>
	/* SVG outline support varies, so the ring is also carried by stroke. */
	.node:focus-visible {
		outline: 2px solid var(--ring);
		outline-offset: 3px;
		stroke: var(--ring);
		stroke-width: 3;
	}
</style>
