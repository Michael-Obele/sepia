<script lang="ts">
	import { ChevronDown, ChevronRight } from '@lucide/svelte';
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';

	let {
		visibleNodeCount,
		visibleLinkCount,
		mode,
		depthReached,
		allTypes,
		typeFilter,
		nodeColor,
		legendOpen = $bindable(false),
		onToggleType
	}: {
		visibleNodeCount: number;
		visibleLinkCount: number;
		mode: 'full' | 'focus';
		depthReached?: number;
		allTypes: string[];
		typeFilter: Set<string>;
		nodeColor: (type: string) => string;
		legendOpen: boolean;
		onToggleType: (type: string) => void;
	} = $props();
</script>

<Card>
	<CardContent class="flex flex-wrap items-center gap-3 p-3">
		<div class="flex flex-wrap items-center gap-1.5">
			<Badge variant="secondary" class="font-mono tabular-nums">
				{visibleNodeCount} nodes
			</Badge>
			<Badge variant="secondary" class="font-mono tabular-nums">
				{visibleLinkCount} edges
			</Badge>
			{#if mode === 'focus'}
				<Badge variant="outline" class="text-muted-foreground">
					depth {depthReached}
				</Badge>
			{/if}
		</div>

		{#if allTypes.length > 0}
			<div class="flex items-center gap-2">
				{#if allTypes.length > 5}
					<button
						type="button"
						onclick={() => (legendOpen = !legendOpen)}
						class="flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
					>
						{#if legendOpen}
							<ChevronDown class="size-3" />
						{:else}
							<ChevronRight class="size-3" />
						{/if}
						<span class="font-medium">{allTypes.length} types</span>
					</button>
				{/if}
				{#if legendOpen || allTypes.length <= 5}
					<div class="flex flex-wrap gap-1.5">
						{#each allTypes as type (type)}
							<button
								type="button"
								onclick={() => onToggleType(type)}
								aria-pressed={typeFilter.size === 0 || typeFilter.has(type)}
								class="flex items-center gap-1.5 rounded-md border px-2 py-0.5 transition-colors hover:bg-accent {typeFilter.size >
									0 && !typeFilter.has(type)
									? 'text-muted-foreground'
									: ''}"
							>
								<span class="size-2 shrink-0 rounded-full" style:background={nodeColor(type)}
								></span>
								<span class="whitespace-nowrap">{type}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</CardContent>
</Card>
