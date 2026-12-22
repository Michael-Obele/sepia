<script lang="ts">
	import { Check, Copy, Cable, Globe, MonitorSmartphone } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';

	let {
		mcpUrl,
		copied,
		onCopy
	}: {
		mcpUrl: string;
		copied: string;
		onCopy: (text: string, key: string) => void;
	} = $props();
</script>

<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<Cable class="size-4" /> How to use the MCP server
		</CardTitle>
		<CardDescription>
			Sepia speaks the Model Context Protocol over Streamable HTTP. One URL, two ways to connect —
			OAuth for web AIs, a Bearer token for local editors.
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		<div class="flex items-center gap-2">
			<code class="flex-1 truncate rounded-md bg-muted px-3 py-2 text-sm">{mcpUrl}</code>
			<Button
				variant="outline"
				size="sm"
				onclick={() => onCopy(mcpUrl, 'mcp-url')}
				class="min-h-11 gap-1 md:min-h-8"
			>
				{#if copied === 'mcp-url'}<Check class="size-4" />{:else}<Copy class="size-4" />{/if}
				Copy URL
			</Button>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div class="rounded-lg border border-primary/20 bg-primary/5 p-4">
				<div class="flex items-center gap-2">
					<Globe class="size-4 text-primary" />
					<p class="text-sm font-semibold text-foreground">Web AIs — OAuth 2.1</p>
				</div>
				<p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
					ChatGPT, Grok, Claude, Perplexity, Le Chat. Paste the URL into their connector settings,
					then sign in with your dashboard password once — it stays connected.
				</p>
			</div>
			<div class="rounded-lg border border-border bg-muted/30 p-4">
				<div class="flex items-center gap-2">
					<MonitorSmartphone class="size-4 text-muted-foreground" />
					<p class="text-sm font-semibold text-foreground">Local editors — Bearer token</p>
				</div>
				<p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
					Claude Code, Cursor, OpenCode, Zed. Add the URL to your MCP config with an Authorization
					header — your access token is below, pre-filled into every snippet.
				</p>
			</div>
		</div>
	</CardContent>
</Card>
