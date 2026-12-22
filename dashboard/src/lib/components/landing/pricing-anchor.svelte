<script lang="ts">
	import { BadgeCheck } from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';

	const anchor = [
		{ name: 'Basic Memory', price: '$15/seat/mo' },
		{ name: 'Mem0', price: 'from $19/mo' },
		{ name: 'Letta', price: '$20/mo' },
		{ name: 'Zep', price: 'from $104/mo' },
		{ name: 'Sepia Hosted', price: '$4.17/mo', us: true }
	];
</script>

<!-- Anchor: honest math -->
<section class="relative px-4 pb-24 sm:pb-32">
	<div class="mx-auto max-w-5xl">
		<div class="grid gap-10 md:grid-cols-2 md:items-center">
			<div>
				<Badge variant="outline" class="mb-4 font-mono text-xs tracking-wider uppercase"
					>The honest math</Badge
				>
				<h2
					class="text-3xl font-semibold tracking-tight sm:text-4xl"
					style="letter-spacing: -0.03em"
				>
					Less than a coffee a week.
				</h2>
				<p class="mt-4 text-muted-foreground">
					Hosted memory usually runs $15–25/month. We are one open-source product with no sales team
					and infrastructure that costs us single digits per user. So we charge what it costs, not
					what the market allows.
				</p>
				<p class="mt-4 flex items-center gap-2 text-sm text-foreground/80">
					<BadgeCheck class="size-4 text-success" />
					And if you ever prefer no dollars at all — self-host the same product, free, forever.
				</p>
			</div>

			<div class="rounded-2xl border border-border/60 bg-card/30">
				{#each anchor as row (row.name)}
					<div
						class={row.us
							? 'flex items-center justify-between rounded-xl border border-brand/40 bg-brand/10 px-5 py-3.5'
							: 'flex items-center justify-between border-b border-border/40 px-5 py-3.5 last:border-b-0'}
					>
						<span class={row.us ? 'font-medium text-foreground' : 'text-muted-foreground'}>
							{row.name}
						</span>
						<span
							class={row.us
								? 'font-mono text-sm font-semibold text-brand tabular-nums'
								: 'font-mono text-sm text-muted-foreground tabular-nums'}
						>
							{row.price}
						</span>
					</div>
				{/each}
			</div>
		</div>
	</div>
</section>
