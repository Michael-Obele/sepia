<script lang="ts">
	import { SearchX } from '@lucide/svelte';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import SectionCard from './section-card.svelte';
	import { fmt } from './utils.js';
	import type { DataPage } from './types.js';

	let { failures }: { failures?: DataPage['failures'] } = $props();
</script>

<!-- The queue, not the count: a zero-result row is only actionable once you
     can see which options it was called with. -->
<SectionCard
	description="Empty results, or ones covering under half the query, from the last 30 days — with the options each was called with, so the cause is read instead of guessed."
>
	{#snippet title()}<SearchX class="size-4" /> Search failures{/snippet}
	{#if failures}
		{#if failures.length === 0}
			<p class="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
				Nothing came back empty or thin in this window.
			</p>
		{:else}
			<ScrollArea class="h-80 overscroll-contain rounded-lg border">
				<ul class="divide-y">
					{#each failures as row (row.id)}
						<li class="space-y-1 p-3">
							<div class="flex flex-wrap items-center gap-2 text-xs">
								<span class="text-muted-foreground tabular-nums">{fmt(row.createdAt)}</span>
								<Badge variant="secondary" class="font-mono text-xs">search</Badge>
								{#if row.engine}
									<Badge variant="outline" class="font-mono text-xs">{row.engine}</Badge>
								{/if}
								<span class="text-muted-foreground tabular-nums">
									{row.hitCount === 0
										? 'empty'
										: `${row.bestMatchedTerms ?? 0}/${row.terms ?? 0} terms`} · {row.hitCount ?? 0}
									hits
									{#if row.options?.min_terms !== undefined}
										· min_terms {row.options.min_terms}{/if}
									{#if row.options?.limit !== undefined}
										· limit {row.options.limit}{/if}
									{#if row.options?.namespace}
										· ns {row.options.namespace}{/if}
									{#if row.options?.type}
										· type {row.options.type}{/if}
									{#if row.options?.engine}
										· asked for {row.options.engine}{/if}
									{#if !row.options}
										· options not recorded (older row){/if}
								</span>
							</div>
							{#if row.queryText}
								<p class="font-mono text-xs wrap-break-word">{row.queryText}</p>
							{:else if row.queryText === ''}
								<!-- Empty string, not null: a "show me recent items" call that older
								     rows recorded with one fake term. Saying "counters-only" here would
								     be false, since this account does store query text. -->
								<p class="text-xs text-muted-foreground">
									empty query — a recent-items call, not a miss
								</p>
							{:else}
								<p class="text-xs text-muted-foreground">
									query text not stored — this account is on the counters-only tier
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			</ScrollArea>
		{/if}
	{/if}
</SectionCard>
