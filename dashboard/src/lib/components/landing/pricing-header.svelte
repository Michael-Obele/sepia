<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';

	let { billing = $bindable() }: { billing: 'annual' | 'monthly' } = $props();
</script>

<!-- Hero + billing toggle -->
<section class="relative overflow-hidden px-4 pt-20 pb-12 sm:pt-28">
	<div class="relative z-10 mx-auto max-w-5xl text-center">
		<Badge class="gap-1.5 bg-brand/15 py-1.5 text-brand ring-1 ring-brand/25">
			Hosted · Beta pricing
		</Badge>

		<h1
			class="mt-6 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl"
			style="letter-spacing: -0.03em"
		>
			One graph. Every AI.
			<br />
			<span class="text-brand">One honest price.</span>
		</h1>

		<p class="mx-auto mt-5 text-lg text-muted-foreground">
			Your first 1,000 memories are free — forever, not a trial. When you outgrow them, Pro is
			{#if billing === 'annual'}
				<span class="font-medium text-foreground">$4.17/month</span> billed annually.
			{:else}
				<span class="font-medium text-foreground">$8/month</span> — or $4.17/month billed annually.
			{/if}
		</p>

		<!-- Billing toggle -->
		<div
			class="mt-10 inline-flex items-center gap-4 rounded-full border border-border/60 bg-card/40 px-5 py-3 backdrop-blur-sm"
		>
			<label
				for="billing-toggle"
				class="cursor-pointer {billing === 'monthly'
					? 'font-medium text-foreground'
					: 'text-muted-foreground'}">Monthly</label
			>
			<Switch
				id="billing-toggle"
				checked={billing === 'annual'}
				onCheckedChange={(checked) => (billing = checked ? 'annual' : 'monthly')}
				aria-label="Toggle annual billing"
			/>
			<label
				for="billing-toggle"
				class="cursor-pointer {billing === 'annual'
					? 'font-medium text-foreground'
					: 'text-muted-foreground'}">Annual</label
			>
			<Badge class="gap-1 bg-success/10 text-success hover:bg-success/10">Save $46/yr</Badge>
		</div>
	</div>
</section>
