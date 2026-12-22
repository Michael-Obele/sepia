<script lang="ts">
	import { Globe } from '@lucide/svelte';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import type { Target } from './types.js';

	let {
		targets,
		selected = $bindable()
	}: {
		targets: Target[];
		selected: string;
	} = $props();
</script>

<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<Globe class="size-4" /> 1. Pick your AI
		</CardTitle>
		<CardDescription
			>Web AIs use OAuth 2.1 — paste the URL and sign in with your dashboard password. Local editors
			use the Bearer token.</CardDescription
		>
	</CardHeader>
	<CardContent>
		<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
			{#each targets as t (t.id)}
				<button
					type="button"
					onclick={() => (selected = t.id)}
					class="flex items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-sm transition-colors {selected ===
					t.id
						? 'border-primary bg-primary/5 ring-1 ring-primary/30'
						: 'border-border/60 bg-card/40 hover:border-border hover:bg-card'}"
				>
					<span
						class="font-medium {selected === t.id ? 'text-foreground' : 'text-muted-foreground'}"
						>{t.name}</span
					>
					<span class="flex shrink-0 items-center gap-1.5">
						{#if t.popular}
							<Badge class="bg-primary/15 text-primary hover:bg-primary/15">Most popular</Badge>
						{/if}
						<Badge variant={t.auth === 'OAuth' ? 'secondary' : 'outline'}>{t.auth}</Badge>
					</span>
				</button>
			{/each}
		</div>
	</CardContent>
</Card>
