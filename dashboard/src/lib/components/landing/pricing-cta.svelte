<script lang="ts">
	import { Code, Download } from '@lucide/svelte';
	import { buttonVariants } from '$lib/components/ui/button/index.js';
</script>

<!-- Final CTA -->
<section class="relative overflow-hidden px-4 pb-28">
	<div class="relative z-10 mx-auto max-w-5xl text-center">
		<h2 class="text-3xl font-semibold tracking-tight sm:text-4xl" style="letter-spacing: -0.03em">
			Your AI starts at zero every session.
		</h2>
		<p class="mx-auto mt-4 text-muted-foreground">
			Give it a memory. The first 1,000 are on us — forever.
		</p>
		<div class="mt-8 flex flex-wrap items-center justify-center gap-3">
			<a href="/signup" class={buttonVariants({ size: 'lg' }) + ' gap-2 px-8'}>
				<Download class="size-4" /> Start free — no card
			</a>
			<a
				href="https://github.com/Michael-Obele/sepia"
				target="_blank"
				rel="noopener"
				class={buttonVariants({ variant: 'outline', size: 'lg' }) + ' gap-2 px-8'}
			>
				<Code class="size-4" /> Self-host instead
			</a>
		</div>
		<p class="mt-4 text-xs text-muted-foreground">
			Export everything · delete anytime · cancel in two clicks
		</p>
	</div>
</section>
