<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '$lib/components/ui/card/index.js';

	let {
		title,
		description,
		children,
		contentClass = ''
	}: {
		title: Snippet;
		description?: string;
		children: Snippet;
		contentClass?: string;
	} = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="flex items-center gap-2 text-base">
			{@render title()}
		</Card.Title>
		{#if description}
			<Card.Description>{description}</Card.Description>
		{/if}
	</Card.Header>
	<Card.Content class={contentClass}>
		{@render children()}
	</Card.Content>
</Card.Root>
