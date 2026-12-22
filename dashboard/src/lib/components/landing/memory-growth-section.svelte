<script lang="ts">
	import { Database, Network, RefreshCw } from '@lucide/svelte';
	import MemoryGrowth from '$lib/components/landing/memory-growth.svelte';
</script>

<!-- Memory growth -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="grid items-center gap-12 lg:grid-cols-2">
			<div>
				<h2
					class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
					style="letter-spacing: -0.03em"
				>
					Memory that compounds.
				</h2>
				<p class="mt-4 text-muted-foreground">
					Every session adds facts, relations, and preferences. Your graph grows richer over time —
					and your AI recalls it all without being reminded.
				</p>
				<div class="mt-8 space-y-3">
					<div class="flex items-start gap-3">
						<Database class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Facts, observations, preferences</p>
							<p class="text-sm text-muted-foreground">
								Memories with importance scoring — the durable context your agents build up.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<Network class="mt-0.5 size-4 shrink-0 text-info" />
						<div>
							<p class="text-sm font-medium text-foreground">Weighted relations</p>
							<p class="text-sm text-muted-foreground">
								Entities connected by typed, weighted edges — a graph, not a log.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<RefreshCw class="mt-0.5 size-4 shrink-0 text-warning" />
						<div>
							<p class="text-sm font-medium text-foreground">Self-maintaining</p>
							<p class="text-sm text-muted-foreground">
								Decay scoring and dedup keep the graph clean — automatically.
							</p>
						</div>
					</div>
				</div>
			</div>
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<MemoryGrowth />
				<p class="mt-2 text-center text-xs text-muted-foreground">
					Illustrative — your graph grows as your agents work.
				</p>
			</div>
		</div>
	</div>
</section>
