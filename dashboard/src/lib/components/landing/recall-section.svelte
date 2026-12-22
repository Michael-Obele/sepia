<script lang="ts">
	import { Network, Search } from '@lucide/svelte';
	import RecallDemo from '$lib/components/landing/recall-demo.svelte';
</script>

<!-- Recall demo -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="grid items-center gap-12 lg:grid-cols-2">
			<div>
				<h2
					class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
					style="letter-spacing: -0.03em"
				>
					Watch your AI remember.
				</h2>
				<p class="mt-4 text-muted-foreground">
					No reminders. No "please recall". Ask anything — the answer comes back with the memory
					attached, sourced from your graph.
				</p>
				<div class="mt-8 space-y-3">
					<div class="flex items-start gap-3">
						<Search class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Unified search</p>
							<p class="text-sm text-muted-foreground">
								One query across memories, entities, and relations.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<Network class="mt-0.5 size-4 shrink-0 text-info" />
						<div>
							<p class="text-sm font-medium text-foreground">Graph traversal</p>
							<p class="text-sm text-muted-foreground">
								BFS from any entity — the answer is one hop away.
							</p>
						</div>
					</div>
				</div>
			</div>
			<RecallDemo />
		</div>
	</div>
</section>
