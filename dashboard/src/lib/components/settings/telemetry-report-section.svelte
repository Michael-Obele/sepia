<script lang="ts">
	import { Activity } from '@lucide/svelte';
	import SectionCard from './section-card.svelte';
	import { fmt, pct } from './utils.js';
	import type { DataPage } from './types.js';

	let { report }: { report?: DataPage['report'] } = $props();
</script>

<!-- Counts, not conclusions: where an outcome cannot be attributed, say so. -->
<SectionCard
	description="Counts, not conclusions. Where an outcome cannot be attributed, it says so instead of guessing."
>
	{#snippet title()}<Activity class="size-4" /> Last 30 days{/snippet}
	{#if report}
		{@const r = report}
		{#if r.tier === 'off' && r.events === 0}
			<p class="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
				Nothing recorded. Turn telemetry on under
				<a href="/app/settings/preferences" class="underline underline-offset-2">Preferences</a> if you
				want to see what this would show.
			</p>
		{:else}
			<div class="space-y-4">
				<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<div class="rounded-lg border p-4">
						<div class="text-2xl font-semibold tabular-nums">{r.searches}</div>
						<div class="text-xs text-muted-foreground">Searches</div>
					</div>
					<div class="rounded-lg border p-4">
						<div class="text-2xl font-semibold tabular-nums">{r.zero_result}</div>
						<div class="text-xs text-muted-foreground">
							Came back empty <span class="tabular-nums">({pct(r.zero_result, r.searches)})</span>
						</div>
						<div class="text-xs text-muted-foreground tabular-nums">
							bare {r.zero_bare} · precision {r.zero_precision} · filtered {r.zero_filtered}{r.zero_unknown
								? ` · unclassifiable ${r.zero_unknown}`
								: ''}
						</div>
					</div>
					<div class="rounded-lg border p-4">
						<div class="text-2xl font-semibold tabular-nums">{r.repeated}</div>
						<div class="text-xs text-muted-foreground">Asked again in the same session</div>
					</div>
					<div class="rounded-lg border p-4">
						<div class="text-2xl font-semibold tabular-nums">{r.latency_ms.p50 ?? '—'}</div>
						<div class="text-xs text-muted-foreground">
							Median ms <span class="tabular-nums">(p95 {r.latency_ms.p95 ?? '—'})</span>
						</div>
					</div>
				</div>

				<dl class="space-y-1 text-xs text-muted-foreground">
					<div class="flex flex-wrap gap-x-2">
						<dt>Outcome known for</dt>
						<dd class="text-foreground tabular-nums">
							{r.correlated_searches} of {r.searches} searches ({pct(
								r.correlated_searches,
								r.searches
							)})
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Chained — another search within 120 s</dt>
						<dd class="text-foreground tabular-nums">
							{r.reformulated} ({pct(r.reformulated, r.correlated_searches)} of attributable searches)
							<span class="text-muted-foreground">— context, not a failure rate</span>
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Retried after an empty result</dt>
						<dd class="text-foreground tabular-nums">
							{r.retried_after_zero} ({pct(r.retried_after_zero, r.correlated_searches)} of attributable
							searches)
							<span class="text-muted-foreground">— the real “that didn’t work” signal</span>
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Out of page</dt>
						<dd class="text-foreground tabular-nums">
							{r.truncated} ({pct(r.truncated, r.searches)}) filled the requested page — more
							existed
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Coverage</dt>
						<dd class="text-foreground tabular-nums">
							avg {r.avg_coverage ?? '—'} · full {r.full_coverage}/{r.coveraged_searches} ({pct(
								r.full_coverage,
								r.coveraged_searches
							)})
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Distinct queries</dt>
						<dd class="text-foreground tabular-nums">{r.distinct_queries}</dd>
					</div>
					<div class="flex flex-wrap gap-x-2">
						<dt>Briefing</dt>
						<dd class="text-foreground tabular-nums">
							{r.briefing.calls} calls, {r.briefing.escalated} escalated, {r.briefing
								.sessions_started_work_first} session(s) started work without one
						</dd>
					</div>
					{#if r.by_engine.length}
						<div class="flex flex-wrap gap-x-2">
							<dt>By engine</dt>
							<dd class="text-foreground">
								{r.by_engine
									.map(
										(e) =>
											`${e.engine}: ${e.searches}${e.explicit ? ` (${e.explicit} asked for)` : ''}`
									)
									.join(' · ')}
								<span class="text-muted-foreground">
									— rows that asked for an engine are self-selected, so this is an observation, not
									an A/B
								</span>
							</dd>
						</div>
					{/if}
					<div class="flex flex-wrap gap-x-2">
						<dt>Oldest row</dt>
						<dd class="text-foreground">{fmt(r.oldest)}</dd>
					</div>
				</dl>
			</div>
		{/if}
	{/if}
</SectionCard>
