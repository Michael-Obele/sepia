<script lang="ts">
	import { Check, CircleCheck } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';

	let {
		name,
		tokenDone,
		verifyDone,
		hasApiKey,
		onMarkStep
	}: {
		name: string;
		tokenDone: boolean;
		verifyDone: boolean;
		hasApiKey: boolean;
		onMarkStep: (idx: number) => void;
	} = $props();
</script>

<Card class={tokenDone || verifyDone ? 'border-primary/20' : ''}>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			3. Memory instructions
			{#if tokenDone && verifyDone}<Badge class="gap-1 bg-primary/15 text-primary"
					><CircleCheck class="size-3" /> Ready</Badge
				>{/if}
		</CardTitle>
		<CardDescription>
			{#if tokenDone && hasApiKey}
				<span class="inline-flex items-center gap-1 text-primary"
					><CircleCheck class="size-3" /> Token ready —</span
				>
				{name} reads the server's built-in instructions automatically — nothing to paste.
			{:else}
				{name} reads the server's built-in instructions automatically — nothing to paste. Copy a config
				above to mark this step done.
			{/if}
		</CardDescription>
	</CardHeader>
	<CardContent>
		{#if hasApiKey && !tokenDone}
			<p class="text-xs text-muted-foreground">
				Copy any config above — it ticks both “Add your token” and this step. Then <button
					type="button"
					onclick={() => onMarkStep(3)}
					class="underline underline-offset-4 hover:text-foreground">mark verify done</button
				> after restarting your editor.
			</p>
		{:else if !hasApiKey}
			<p class="text-xs text-muted-foreground">
				Create an API key above to unlock configs — copying one ticks the remaining steps.
			</p>
		{:else}
			<Button
				variant="outline"
				size="sm"
				onclick={() => onMarkStep(3)}
				class="min-h-11 gap-1.5 md:min-h-8 {verifyDone ? 'border-primary/30 bg-primary/5' : ''}"
			>
				{#if verifyDone}<CircleCheck class="size-3.5 text-primary" /> Verified{:else}<Check
						class="size-3.5"
					/> I've verified — mark done{/if}
			</Button>
		{/if}
	</CardContent>
</Card>
