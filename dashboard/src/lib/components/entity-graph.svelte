<script lang="ts">
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { getGraph, getFullGraph, getGraphRoot, getEntities } from '$lib/remote/index.js';
	import type { GraphResult } from '@sepia/shared';
	import { forceManyBody, forceLink, forceCenter, forceCollide } from 'd3-force';

	import GraphToolbar from '$lib/components/graph/graph-toolbar.svelte';
	import GraphCanvas from '$lib/components/graph/graph-canvas.svelte';
	import GraphLegend from '$lib/components/graph/graph-legend.svelte';
	import { buildTypeColorMap, nodeRadius } from '$lib/components/graph/palette';
	import type { SimLink, SimNode } from '$lib/components/graph/types';

	let {
		focus = ''
	}: {
		/** Entity id to centre on (focus mode). Empty = full graph. */
		focus?: string;
	} = $props();

	let mode = $state<'full' | 'focus'>('full');
	let rootId = $state('');
	let depth = $state(2);
	let graphData = $state<GraphResult | null>(null);
	let loading = $state(true);
	let error = $state('');

	let rootSearch = $state('');
	let rootResults = $state<Awaited<ReturnType<typeof getEntities>>>([]);

	let sticky = $state(true);
	let typeFilter = $state<Set<string>>(new Set());
	let legendOpen = $state(false);

	// Pick a default root: the focus prop, else the entity with the most
	// relations. A frequently-opened entity may have no edges at all.
	$effect(() => {
		if (focus) {
			mode = 'focus';
			rootId = focus;
		} else if (!rootId) {
			getGraphRoot().then((root) => {
				if (root) rootId = root.id;
			});
		}
	});

	async function loadGraph() {
		loading = true;
		error = '';
		try {
			if (mode === 'full') {
				graphData = await getFullGraph();
			} else {
				if (!rootId) return;
				graphData = await getGraph({ start_id: rootId, depth });
			}
		} catch (e) {
			error = (e as Error)?.message ?? 'Failed to load graph';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (mode === 'full') {
			loadGraph();
		} else if (rootId) {
			loadGraph();
		}
	});

	// Fresh copies so the force simulation can mutate x/y/vx/vy freely.
	const simNodes = $derived<SimNode[]>(graphData?.nodes.map((n) => ({ ...n })) ?? []);
	const simLinks = $derived<SimLink[]>(graphData?.edges.map((e) => ({ ...e })) ?? []);

	const allTypes = $derived([...new Set(simNodes.map((n) => n.type))].sort());
	const typeColorMap = $derived(buildTypeColorMap(allTypes));

	function nodeColor(type: string): string {
		return typeColorMap.get(type) ?? 'var(--muted-foreground)';
	}

	// Node id to type lookup so edge filtering can resolve string endpoints.
	const nodeTypeById = $derived.by(() => {
		const map = new Map<string, string>();
		for (const node of simNodes) map.set(node.id, node.type);
		return map;
	});

	// Type filter: empty set = show everything.
	const activeTypes = $derived(typeFilter.size === 0 ? null : typeFilter);

	const visibleNodes = $derived(
		activeTypes ? simNodes.filter((n) => activeTypes.has(n.type)) : simNodes
	);

	const visibleLinks = $derived(
		activeTypes
			? simLinks.filter((link) => {
					const src = typeof link.source === 'object' ? link.source.id : String(link.source);
					const tgt = typeof link.target === 'object' ? link.target.id : String(link.target);
					return (
						activeTypes.has(nodeTypeById.get(src) ?? '') &&
						activeTypes.has(nodeTypeById.get(tgt) ?? '')
					);
				})
			: simLinks
	);

	const linkForce = $derived(
		forceLink<SimNode, SimLink>(visibleLinks)
			.id((d) => d.id)
			.distance(90)
			.strength(0.4)
	);
	const chargeForce = forceManyBody<SimNode>().strength(-260);
	const collideForce = forceCollide<SimNode>().radius((d) => nodeRadius(d) + 4);
	const centerForce = forceCenter<SimNode>();

	// Stable references: ForceSimulation restarts whenever `data` or the
	// forces' contents change, and a fresh object every render never settles.
	const simData = $derived({ nodes: visibleNodes, links: visibleLinks });

	let chartSize = $state({ width: 0, height: 0 });
	const onResize = (e: { width: number; height: number }) => {
		chartSize = { width: e.width, height: e.height };
	};

	const simForces = $derived({
		link: linkForce,
		charge: chargeForce,
		collide: collideForce,
		center: centerForce.x(chartSize.width / 2).y(chartSize.height / 2)
	});

	function toggleType(type: string) {
		const next = new Set(typeFilter);
		if (next.has(type)) {
			next.delete(type);
		} else {
			next.add(type);
		}
		typeFilter = next;
	}

	async function searchRoots() {
		if (!rootSearch.trim()) {
			rootResults = [];
			return;
		}
		rootResults = await getEntities({ q: rootSearch, limit: 8 });
	}

	function pickRoot(id: string, name: string) {
		// Only set rootId; the effect above owns loading. Calling loadGraph
		// here too fired two identical traversals per pick.
		rootId = id;
		rootSearch = name;
		rootResults = [];
	}

	function setSticky(next: boolean | 'indeterminate') {
		sticky = next === true;
	}
</script>

<!--
	The force-directed view of the knowledge graph, mounted as a panel by
	/app/entities. It renders the same nodes the list shows, so the route owns
	the heading and this component carries none.
-->
<div class="space-y-4">
	<GraphToolbar
		bind:mode
		bind:rootSearch
		{rootResults}
		bind:depth
		{typeFilter}
		{sticky}
		{allTypes}
		{loading}
		onSearchRoots={searchRoots}
		onPickRoot={pickRoot}
		onLoadGraph={loadGraph}
		onToggleType={toggleType}
		onClearTypes={() => (typeFilter = new Set())}
		onStickyChange={setSticky}
	/>

	{#if error}
		<p class="text-sm text-destructive">{error}</p>
	{/if}

	<!--
		An isolated entity is a legitimate answer, not a failure. Say so and
		offer the way out instead of rendering one lonely dot.
	-->
	{#if mode === 'focus' && graphData && !loading && graphData.edges.length === 0}
		<p class="text-sm text-muted-foreground">
			<strong class="font-medium text-foreground">{graphData.nodes[0]?.label}</strong> has no
			relations yet, so there is nothing to traverse from it. Add one from its entity page, or
			<button type="button" onclick={() => (mode = 'full')} class="underline underline-offset-2">
				view the full graph
			</button>.
		</p>
	{/if}

	<Card>
		<CardContent class="p-0">
			{#if loading}
				<Skeleton class="min-h-100 w-full rounded-none" />
			{:else if graphData && visibleNodes.length > 0}
				<GraphCanvas
					edges={graphData.edges}
					allNodes={simNodes}
					{visibleNodes}
					{visibleLinks}
					{simForces}
					{simData}
					{onResize}
					{nodeColor}
					{sticky}
				/>
			{:else}
				<div class="flex min-h-100 items-center justify-center text-sm text-muted-foreground">
					{#if mode === 'full'}
						No entities match the selected types.
					{:else}
						Pick a root entity to explore the graph.
					{/if}
				</div>
			{/if}
		</CardContent>
	</Card>

	{#if graphData && visibleNodes.length > 0}
		<GraphLegend
			visibleNodeCount={visibleNodes.length}
			visibleLinkCount={visibleLinks.length}
			{mode}
			depthReached={graphData.depth_reached}
			{allTypes}
			{typeFilter}
			{nodeColor}
			bind:legendOpen
			onToggleType={toggleType}
		/>
	{/if}
</div>
