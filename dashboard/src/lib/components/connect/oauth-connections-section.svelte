<script lang="ts">
	import { Clock3, Globe, Unlink } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { formatDate } from '$lib/format.js';
	import { disconnectConnection } from '$lib/remote/index.js';
	import type { ConnectionRow } from '$lib/remote/connections.remote.js';
	import { toast } from 'svelte-sonner';

	let { connections, loaded }: { connections: ConnectionRow[]; loaded: boolean } = $props();

	let disconnectingId = $state<string | null>(null);
	let pendingDisconnect: { clientId: string; name: string } | null = $state(null);

	function hostFromUris(uris: string[]): string {
		for (const u of uris) {
			try {
				return new URL(u).hostname;
			} catch {
				// ignore
			}
		}
		return 'unknown';
	}

	async function confirmDisconnect() {
		if (!pendingDisconnect) return;
		const { clientId, name } = pendingDisconnect;
		pendingDisconnect = null;
		disconnectingId = clientId;
		try {
			await disconnectConnection(clientId);
			toast.success(`Disconnected ${name}`);
			// The usage meter counts live connections, so both planes have to
			// re-read; a full reload re-reads everything anyway.
			window.location.reload();
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Failed to disconnect');
		} finally {
			disconnectingId = null;
		}
	}
</script>

<!-- Web AI connections: the OTHER plane. OAuth 2.1, counted against the
     plan, unlike the API keys which never count. -->
<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<Globe class="size-4" /> Web AI connections
			<Badge
				variant="outline"
				class="border-primary/30 bg-primary/10 font-mono text-xs tracking-wider text-primary uppercase"
				>Counts toward limit</Badge
			>
		</CardTitle>
		<CardDescription>
			Web AIs connect over OAuth 2.1 — ChatGPT, Claude (web), Grok, Gemini, Perplexity, Le Chat.
			Each account you authorize counts as one. The API keys above are a separate system and never
			count.
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		{#if !loaded}
			<Skeleton class="h-16 w-full" />
		{:else if connections.length === 0}
			<p class="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
				No Web AI connections yet. Connect one with step 1 above — paste the MCP URL into your AI
				and authorize it.
			</p>
		{:else}
			<ul class="space-y-2">
				{#each connections as c (c.clientId)}
					<li class="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
						<div class="min-w-0 flex-1">
							<div class="flex flex-wrap items-center gap-2">
								<span
									class="inline-flex size-6 items-center justify-center rounded-md bg-primary/15 text-primary"
								>
									<Globe class="size-3.5" />
								</span>
								<span class="text-sm font-medium">{c.name}</span>
								{#if c.local}
									<Badge variant="outline" class="text-muted-foreground"
										>Local — doesn’t count</Badge
									>
								{/if}
								<Badge variant="secondary" class="font-mono text-xs font-normal"
									>{hostFromUris(c.redirectUris)}</Badge
								>
								{#if c.active}
									<Badge class="gap-1 bg-primary/15 text-primary hover:bg-primary/15 ">
										<span class="size-1.5 rounded-full bg-primary"></span> Active
									</Badge>
								{:else}
									<Badge variant="outline" class="gap-1 text-muted-foreground">
										<Clock3 class="size-3" /> Inactive
									</Badge>
								{/if}
							</div>
							<p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
								<span class="inline-flex items-center gap-1"
									><Clock3 class="size-3" /> Connected {formatDate(c.createdAt)}</span
								>
								{#if c.lastUsedAt}
									<span>· Last used {formatDate(c.lastUsedAt)}</span>
								{/if}
								<span
									class="font-mono underline decoration-dotted underline-offset-2"
									title={c.clientId}>{c.clientId.slice(0, 8)}…</span
								>
							</p>
						</div>
						<Button
							size="sm"
							variant="outline"
							class="min-h-11 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive md:min-h-8"
							disabled={disconnectingId === c.clientId}
							onclick={() => (pendingDisconnect = { clientId: c.clientId, name: c.name })}
						>
							<Unlink class="size-3.5" />
							{disconnectingId === c.clientId ? 'Disconnecting…' : 'Disconnect'}
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</CardContent>
</Card>

<!-- Disconnect confirmation: revoking tokens frees the counted slot. -->
<AlertDialog.Root
	open={!!pendingDisconnect}
	onOpenChange={(o) => {
		if (!o) pendingDisconnect = null;
	}}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Disconnect {pendingDisconnect?.name ?? 'Web AI'}?</AlertDialog.Title>
			<AlertDialog.Description>
				This will revoke all tokens for this connection and free the slot. The Web AI will need to
				re-authorize to reconnect. This cannot be undone.
				{#if pendingDisconnect}
					<!-- Two accounts of one provider share a name, so identify the exact row. -->
					<span class="mt-2 block font-mono text-xs">
						{pendingDisconnect.clientId.slice(0, 8)}…
					</span>
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action
				class="text-destructive-foreground bg-destructive hover:bg-destructive/90"
				onclick={confirmDisconnect}
			>
				Disconnect
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
