<script lang="ts">
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import SectionCard from './section-card.svelte';
	import { fmt } from './utils.js';
	import type { DataPage } from './types.js';

	let { events }: { events?: DataPage['events'] } = $props();
</script>

<!-- Transparency viewer: the owner sees the rows themselves. -->
<SectionCard description="The 50 most recent, exactly as they sit in your database.">
	{#snippet title()}Stored telemetry rows{/snippet}
	{#if events}
		{#if events.length === 0}
			<p class="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
				No rows stored for this account.
			</p>
		{:else}
			<ScrollArea class="h-80 overscroll-contain rounded-lg border">
				<ul class="divide-y">
					{#each events as row (row.id)}
						<li class="space-y-1 p-3">
							<div class="flex flex-wrap items-center gap-2 text-xs">
								<span class="font-mono text-xs text-muted-foreground">{fmt(row.createdAt)}</span>
								<Badge variant="secondary" class="font-mono text-xs">
									{row.tool}{row.action ? `/${row.action}` : ''}
								</Badge>
								{#if row.engine}
									<Badge variant="outline" class="font-mono text-xs">{row.engine}</Badge>
								{/if}
								{#if row.hitCount !== null}
									<span class="text-muted-foreground tabular-nums">
										{row.hitCount} hits · {row.bestMatchedTerms ?? '—'}/{row.terms ?? '—'} terms ·
										{row.latencyMs ?? '—'}ms
									</span>
								{/if}
							</div>
							{#if row.queryText}
								<p class="font-mono text-xs wrap-break-word">{row.queryText}</p>
							{/if}
						</li>
					{/each}
				</ul>
			</ScrollArea>
		{/if}
	{/if}
</SectionCard>
