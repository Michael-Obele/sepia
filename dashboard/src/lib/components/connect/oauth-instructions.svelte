<script lang="ts">
	import { Check, CircleCheck, Copy, ExternalLink } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import { MEMORY_CONTRACT, MEMORY_CONTRACT_QUICK } from '@sepia/shared/types';

	let {
		name,
		instructionsLocation,
		done,
		copied,
		onCopy
	}: {
		name: string;
		instructionsLocation?: string;
		done: boolean;
		copied: string;
		onCopy: (text: string, key: string) => void;
	} = $props();
</script>

<Card class={done ? 'border-primary/20' : ''}>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			3. Add the memory instructions
			{#if done}<Badge class="gap-1 bg-primary/15 text-primary"
					><CircleCheck class="size-3" /> Copied</Badge
				>{/if}
		</CardTitle>
		<CardDescription>
			Web AIs don't always read the MCP server's built-in instructions. Paste this into
			{name}'s custom instructions so it remembers to search and save to your memory.
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		<Tabs.Root value="quick">
			<Tabs.List>
				<Tabs.Trigger value="quick">Quick start</Tabs.Trigger>
				<Tabs.Trigger value="full">Full contract</Tabs.Trigger>
			</Tabs.List>
			<Tabs.Content value="quick" class="space-y-3">
				<pre
					class="max-h-64 overflow-y-auto overscroll-contain rounded-md bg-muted p-4 text-xs leading-relaxed whitespace-pre-wrap"><code
						>{MEMORY_CONTRACT_QUICK}</code
					></pre>
				<Button
					variant={done ? 'secondary' : 'outline'}
					size="sm"
					onclick={() => onCopy(MEMORY_CONTRACT_QUICK, 'quick')}
					class="min-h-11 gap-1 md:min-h-8"
				>
					{#if copied === 'quick'}<Check class="size-4 text-primary" /> Copied{:else if done}<CircleCheck
							class="size-4 text-primary"
						/> Copied — step done{:else}<Copy class="size-4" /> Copy quick instructions{/if}
				</Button>
			</Tabs.Content>
			<Tabs.Content value="full" class="space-y-3">
				<pre
					class="max-h-64 overflow-y-auto overscroll-contain rounded-md bg-muted p-4 text-xs leading-relaxed whitespace-pre-wrap"><code
						>{MEMORY_CONTRACT}</code
					></pre>
				<Button
					variant={done ? 'secondary' : 'outline'}
					size="sm"
					onclick={() => onCopy(MEMORY_CONTRACT, 'full')}
					class="min-h-11 gap-1 md:min-h-8"
				>
					{#if copied === 'full'}<Check class="size-4 text-primary" /> Copied{:else if done}<CircleCheck
							class="size-4 text-primary"
						/> Copied — step done{:else}<Copy class="size-4" /> Copy full contract{/if}
				</Button>
			</Tabs.Content>
		</Tabs.Root>
		{#if instructionsLocation}
			<div
				class="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground"
			>
				{#if done}<CircleCheck class="mt-0.5 size-3.5 shrink-0 text-primary" />{:else}<ExternalLink
						class="mt-0.5 size-3.5 shrink-0"
					/>{/if}
				<span>
					Paste it in <span class="font-medium text-foreground">{instructionsLocation}</span>. The
					quick version fits most fields; use the full contract if there's room.
				</span>
			</div>
		{/if}
	</CardContent>
</Card>
