<script lang="ts">
	import { Check, CircleCheck, Copy, Eye, EyeOff, Server } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import type { Target } from './types.js';
	import { MCP_URL, buildBearer } from './config.js';

	let {
		target,
		done,
		copied,
		onCopy,
		hasApiKey,
		credential,
		maskedCredential,
		onMarkStep
	}: {
		target: Target;
		done: boolean[];
		copied: string;
		onCopy: (text: string, key: string) => void;
		hasApiKey: boolean;
		credential: string;
		maskedCredential: string;
		onMarkStep: (idx: number) => void;
	} = $props();

	const bearerConfig = $derived(buildBearer(credential));
	const displayBearerConfig = $derived(buildBearer(maskedCredential));

	// Token visibility: hidden by default, revealed per config via the eye toggle.
	let revealed = $state<Record<string, boolean>>({});
	function toggleReveal(key: string) {
		revealed[key] = !revealed[key];
	}
</script>

<!-- Step 2: personalized setup. Copying ticks progress (goal gradient). -->
<Card class={done[1] ? 'border-primary/20' : ''}>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<Server class="size-4" /> 2. Your setup — {target.name}
			{#if done[1]}<Badge class="gap-1 bg-primary/15 text-primary"
					><CircleCheck class="size-3" /> Copied</Badge
				>{/if}
		</CardTitle>
		<CardDescription>
			{#if target.auth === 'OAuth'}
				Paste the URL into your AI, then authorize with your dashboard password.
			{:else}
				Add this config to your MCP settings, then set the Authorization header.
			{/if}
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		{#if target.auth === 'OAuth'}
			<div class="flex items-center gap-2">
				<code class="flex-1 truncate rounded-md bg-muted px-3 py-2 text-sm">{MCP_URL}</code>
				<Button
					variant={done[1] ? 'secondary' : 'outline'}
					size="sm"
					onclick={() => onCopy(MCP_URL, 'url')}
					class="min-h-11 gap-1 md:min-h-8"
				>
					{#if copied === 'url'}<Check class="size-4 text-primary" /> Copied{:else if done[1]}<CircleCheck
							class="size-4 text-primary"
						/> Copied{:else}<Copy class="size-4" /> Copy URL{/if}
				</Button>
			</div>
			<ol class="space-y-2">
				{#each target.steps as step, i (i)}
					<li
						class="flex items-start gap-3 text-sm {i === 1 && done[1]
							? 'text-foreground'
							: 'text-muted-foreground'}"
					>
						<span
							class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-xs {i ===
								1 && done[1]
								? 'bg-primary text-primary-foreground'
								: 'bg-muted/60 text-foreground'}"
						>
							{#if i === 1 && done[1]}<Check class="size-3" />{:else}{i + 1}{/if}
						</span>
						<span
							class="leading-relaxed {i === 1 && done[1]
								? 'line-through decoration-primary/30'
								: ''}">{step}</span
						>
					</li>
				{/each}
			</ol>
			<div class="flex flex-wrap gap-2 pt-1">
				<Button
					variant="outline"
					size="sm"
					onclick={() => onMarkStep(2)}
					class="min-h-11 gap-1.5 md:min-h-8 {done[2] ? 'border-primary/30 bg-primary/5' : ''}"
				>
					{#if done[2]}<CircleCheck class="size-3.5 text-primary" /> Authorized{:else}<Check
							class="size-3.5"
						/> I've authorized{/if}
				</Button>
				<span class="text-xs leading-8 text-muted-foreground"
					>Tap after signing in — we can't detect it automatically.</span
				>
			</div>
		{:else}
			{#if hasApiKey}
				<div class="relative">
					<pre
						class="overflow-x-auto overscroll-contain rounded-md bg-muted p-4 text-xs leading-relaxed"><code
							>{revealed['config'] ? bearerConfig : displayBearerConfig}</code
						></pre>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						class="absolute top-2 right-2 min-h-11 min-w-11 text-muted-foreground hover:text-foreground md:min-h-8 md:min-w-8"
						aria-label={revealed['config'] ? 'Hide token' : 'Show token'}
						onclick={() => toggleReveal('config')}
					>
						{#if revealed['config']}<EyeOff class="size-4" />{:else}<Eye class="size-4" />{/if}
					</Button>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<Button
						variant={done[1] ? 'secondary' : 'outline'}
						size="sm"
						onclick={() => onCopy(bearerConfig, 'config')}
						class="min-h-11 gap-1 md:min-h-8 {done[1] ? 'border-primary/30' : ''}"
					>
						{#if copied === 'config'}<Check class="size-4 text-primary" /> Copied{:else if done[1]}<CircleCheck
								class="size-4 text-primary"
							/> Copied{:else}<Copy class="size-4" /> Copy config{/if}
					</Button>
					<Button
						variant="outline"
						size="sm"
						onclick={() => onMarkStep(2)}
						class="min-h-11 gap-1.5 md:min-h-8 {done[2] ? 'border-primary/30 bg-primary/5' : ''}"
					>
						{#if done[2]}<CircleCheck class="size-3.5 text-primary" /> Token added{:else}<Check
								class="size-3.5"
							/> I've added the token{/if}
					</Button>
					<p class="text-xs text-muted-foreground">
						Cursor and Zed use slightly different config keys — see the
						<a href="#editors" class="underline underline-offset-4 hover:text-foreground">
							per-editor configs
						</a>
						below for ready-to-paste snippets with your API key.
					</p>
				</div>
			{:else}
				<p class="text-sm text-muted-foreground">
					Create an API key above to unlock the config for {target.name}.
				</p>
			{/if}
		{/if}
	</CardContent>
</Card>
