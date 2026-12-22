<script lang="ts">
	import { Check, Copy, KeyRound, Pencil, RefreshCw, Trash2, TriangleAlert } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { formatDate } from '$lib/format.js';
	import { deleteApiKey, regenerateApiKey } from '$lib/remote/index.js';
	import type { ConnectApiKey } from '$lib/remote/connections.remote.js';
	import ApiKeyDialog from '$lib/components/api-key-form-dialog.svelte';
	import { toast } from 'svelte-sonner';
	import type { Snippet } from 'svelte';

	let {
		apiKeys,
		loaded,
		newKey,
		copied,
		onCopy,
		onReload,
		onKeyRotated,
		children
	}: {
		apiKeys: ConnectApiKey[];
		loaded: boolean;
		newKey: string | null;
		copied: string;
		onCopy: (text: string, key: string) => void;
		onReload: () => Promise<void>;
		onKeyRotated: (key: string) => void;
		children?: Snippet;
	} = $props();

	const hasApiKey = $derived(apiKeys.length > 0);
	let regenerating = $state<string | null>(null);
	// Naming a key happens in a modal: create, and rename an existing one.
	let createKeyOpen = $state(false);
	let renameKeyOpen = $state(false);
	let editingKey = $state<{ id: string; name: string } | null>(null);

	/** Rotate = mint a replacement that keeps the same name, then drop the old key. */
	async function regenerate(id: string) {
		regenerating = id;
		try {
			const { key } = await regenerateApiKey(id);
			onKeyRotated(key);
			toast.success('Key regenerated — copy the new key now');
			await onReload();
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Failed to regenerate API key');
		} finally {
			regenerating = null;
		}
	}

	async function remove(id: string) {
		try {
			await deleteApiKey(id);
			toast.success('API key deleted');
			await onReload();
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Failed to delete API key');
		}
	}
</script>

<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<KeyRound class="size-4" /> Your API key
		</CardTitle>
		<CardDescription>
			The recommended credential for local editors. API keys don't expire and don't rotate — set
			them once and forget them. (The session token works too, but it rotates on every sign-in.)
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		{#if newKey}
			<div class="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
				<code class="flex-1 font-mono text-sm break-all">{newKey}</code>
				<Button
					size="sm"
					variant="outline"
					class="min-h-11 min-w-11 md:min-h-8 md:min-w-8"
					onclick={() => onCopy(newKey!, 'new-key')}
				>
					{#if copied === 'new-key'}<Check class="size-4" />{:else}<Copy class="size-4" />{/if}
				</Button>
			</div>
			<p class="text-xs text-muted-foreground">
				Copy it now — it is shown only once. It's already pre-filled into every config below.
			</p>
		{/if}

		<div class="flex flex-wrap items-center gap-2">
			<Button onclick={() => (createKeyOpen = true)} class="min-h-11 gap-1.5 md:min-h-9">
				<KeyRound class="size-4" />
				Create API key
			</Button>
			{#if hasApiKey}
				<Button
					variant="outline"
					size="sm"
					onclick={() => regenerate(apiKeys[0].id)}
					disabled={regenerating !== null}
					class="min-h-11 gap-1.5 md:min-h-8"
				>
					<RefreshCw class="size-3.5" />
					{regenerating === apiKeys[0].id ? 'Regenerating…' : 'Regenerate'}
				</Button>
			{/if}
		</div>
		<ApiKeyDialog
			bind:open={createKeyOpen}
			onCreated={(created) => onKeyRotated(created.key)}
			onSaved={onReload}
		/>
		<ApiKeyDialog bind:open={renameKeyOpen} editing={editingKey} onSaved={onReload} />

		{#if !loaded}
			<Skeleton class="h-10 w-full" />
		{:else if apiKeys.length === 0}
			<p class="text-sm text-muted-foreground">
				No API keys yet — create one to unlock the one-line installer and per-editor configs below.
			</p>
		{:else}
			<ul class="space-y-2">
				{#each apiKeys as key (key.id)}
					<li class="flex items-center justify-between rounded-lg border p-3">
						<div>
							<p class="text-sm font-medium">{key.name}</p>
							<p class="text-xs text-muted-foreground">
								{#if key.start}<code class="font-mono text-foreground">{key.start}…</code> ·
								{/if}Created {formatDate(key.createdAt)}
								{#if key.lastRequest}
									· last used {formatDate(key.lastRequest)}{/if}
							</p>
						</div>
						<div class="flex items-center gap-1">
							<Button
								size="sm"
								variant="ghost"
								class="min-h-11 gap-1 md:min-h-8"
								onclick={() => regenerate(key.id)}
								disabled={regenerating !== null}
							>
								<RefreshCw class="size-3.5" />
								Regenerate
							</Button>
							<Button
								size="sm"
								variant="ghost"
								class="min-h-11 min-w-11 md:min-h-8 md:min-w-8"
								aria-label={`Rename ${key.name}`}
								onclick={() => {
									editingKey = { id: key.id, name: key.name };
									renameKeyOpen = true;
								}}
							>
								<Pencil class="size-4" />
							</Button>
							<Button
								size="sm"
								variant="ghost"
								class="min-h-11 min-w-11 md:min-h-8 md:min-w-8"
								aria-label={`Delete ${key.name}`}
								onclick={() => remove(key.id)}
							>
								<Trash2 class="size-4" />
							</Button>
						</div>
					</li>
				{/each}
			</ul>
		{/if}

		<div
			class="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground"
		>
			<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
			<span>
				Keep your key private — it grants full read/write access to your memory. OAuth clients
				(ChatGPT, Grok, …) sign in separately and never need it.
			</span>
		</div>

		{@render children?.()}
	</CardContent>
</Card>
