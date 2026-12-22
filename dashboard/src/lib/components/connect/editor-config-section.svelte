<script lang="ts">
	import { Check, Copy, Eye, EyeOff, FileText, Terminal } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import { editors } from './editors.js';
	import { BASE, buildConfigs } from './config.js';

	let {
		credential,
		maskedCredential,
		copied,
		onCopy,
		enabled
	}: {
		credential: string;
		maskedCredential: string;
		copied: string;
		onCopy: (text: string, key: string) => void;
		enabled: boolean;
	} = $props();

	const bearerCredentialLabel = 'API key';
	const editorConfigs = $derived(buildConfigs(credential));
	const displayConfigs = $derived(buildConfigs(maskedCredential));
	const oneLiner = $derived(`SEPIA_TOKEN=${credential} curl -fsSL ${BASE}/install | bash`);
	const displayOneLiner = $derived(
		`SEPIA_TOKEN=${maskedCredential} curl -fsSL ${BASE}/install | bash`
	);
	const oneLinerGlobal = $derived(
		`SEPIA_TOKEN=${credential} SEPIA_SCOPE=global curl -fsSL ${BASE}/install | bash`
	);
	const displayOneLinerGlobal = $derived(
		`SEPIA_TOKEN=${maskedCredential} SEPIA_SCOPE=global curl -fsSL ${BASE}/install | bash`
	);

	let revealed = $state<Record<string, boolean>>({});
	function toggleReveal(key: string) {
		revealed[key] = !revealed[key];
	}
</script>

{#if enabled}
	<!-- One-line installer: patches MCP configs with the API key. -->
	<div class="rounded-lg border border-border/50 bg-muted p-3">
		<p
			class="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
		>
			<Terminal class="size-3.5" /> One-line installer — also patches MCP configs
		</p>
		<div class="space-y-1.5 font-mono text-xs">
			<div class="flex items-center gap-2">
				<code class="flex-1 truncate">{revealed['oneliner'] ? oneLiner : displayOneLiner}</code>
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					onclick={() => toggleReveal('oneliner')}
					class="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground md:min-h-6 md:min-w-6"
					aria-label={revealed['oneliner'] ? 'Hide token' : 'Show token'}
				>
					{#if revealed['oneliner']}<EyeOff class="size-3" />{:else}<Eye class="size-3" />{/if}
				</Button>
				<Button
					variant="ghost"
					size="xs"
					onclick={() => onCopy(oneLiner, 'oneliner')}
					class="min-h-11 gap-1 md:min-h-6"
				>
					{#if copied === 'oneliner'}<Check class="size-3" />{:else}<Copy class="size-3" />{/if}
					Copy
				</Button>
			</div>
			<div class="flex items-center gap-2">
				<code class="flex-1 truncate"
					>{revealed['oneliner-global'] ? oneLinerGlobal : displayOneLinerGlobal}</code
				>
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					onclick={() => toggleReveal('oneliner-global')}
					class="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground md:min-h-6 md:min-w-6"
					aria-label={revealed['oneliner-global'] ? 'Hide token' : 'Show token'}
				>
					{#if revealed['oneliner-global']}<EyeOff class="size-3" />{:else}<Eye
							class="size-3"
						/>{/if}
				</Button>
				<Button
					variant="ghost"
					size="xs"
					onclick={() => onCopy(oneLinerGlobal, 'oneliner-global')}
					class="min-h-11 gap-1 md:min-h-6"
				>
					{#if copied === 'oneliner-global'}<Check class="size-3" />{:else}<Copy
							class="size-3"
						/>{/if}
					Copy
				</Button>
			</div>
		</div>
		<p class="mt-2 text-xs text-muted-foreground">
			Global = one-and-done for this machine. Add
			<code class="rounded bg-muted px-1 font-mono">SEPIA_SCOPE=global</code> to skip repo files.
			Fallback:
			<code class="rounded bg-muted px-1 font-mono">npx skills add Michael-Obele/sepia</code>.
		</p>
	</div>

	<!-- Per-editor configs, API key pre-filled. -->
	<div id="editors">
		<p
			class="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
		>
			<FileText class="size-3.5" /> Per-editor configs — {bearerCredentialLabel} pre-filled
		</p>
		<Tabs.Root value="vscode">
			<Tabs.List class="h-auto flex-wrap gap-1 p-1">
				{#each editors as ed (ed.id)}
					<Tabs.Trigger
						value={ed.id}
						class="min-h-11 gap-1.5 px-3 py-1.5 text-xs sm:min-h-8 sm:text-sm"
					>
						{ed.label}
					</Tabs.Trigger>
				{/each}
			</Tabs.List>

			{#each editors as ed (ed.id)}
				<Tabs.Content value={ed.id} class="mt-4 space-y-3">
					<div class="overflow-hidden rounded-lg border border-border/50 bg-muted">
						<div
							class="flex items-center justify-between border-b border-border/50 bg-card/50 px-3 py-1.5"
						>
							<span class="font-mono text-xs text-muted-foreground">{ed.file}</span>
							<div class="flex items-center gap-1">
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onclick={() => toggleReveal(ed.id)}
									class="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground md:min-h-6 md:min-w-6"
									aria-label={revealed[ed.id] ? 'Hide token' : 'Show token'}
								>
									{#if revealed[ed.id]}<EyeOff class="size-3" />{:else}<Eye class="size-3" />{/if}
								</Button>
								<Button
									variant="ghost"
									size="xs"
									onclick={() => onCopy(editorConfigs[ed.config], ed.id)}
									class="min-h-11 gap-1 md:min-h-6"
								>
									{#if copied === ed.id}<Check class="size-3 text-success" />
										Copy
									{:else}
										<Copy class="size-3" /> Copy{/if}
								</Button>
							</div>
						</div>
						{#if ed.id === 'zed'}
							<pre class="overflow-x-auto overscroll-contain p-3 text-xs leading-relaxed"><code
									>{revealed['zed'] ? editorConfigs.zedRemote : displayConfigs.zedRemote}</code
								></pre>
							<details class="border-t border-border/50 bg-card/30">
								<summary
									class="flex min-h-11 cursor-pointer items-center px-3 py-2 text-xs font-medium text-foreground"
									>Fallback: stdio bridge via mcp-remote (older Zed) — click to show</summary
								>
								<div class="border-t border-border/50 bg-muted p-3">
									<pre class="overflow-x-auto overscroll-contain text-xs leading-relaxed"><code
											>{revealed['zedBridge']
												? editorConfigs.zedBridge
												: displayConfigs.zedBridge}</code
										></pre>
									<Button
										variant="ghost"
										size="xs"
										onclick={() => onCopy(editorConfigs.zedBridge, 'zedBridge')}
										class="mt-2 min-h-11 gap-1 md:min-h-6"
									>
										{#if copied === 'zedBridge'}<Check class="size-3" /> Copied{:else}<Copy
												class="size-3"
											/> Copy bridge{/if}
									</Button>
								</div>
							</details>
						{:else}
							<pre class="overflow-x-auto overscroll-contain p-3 text-xs leading-relaxed"><code
									>{revealed[ed.id] ? editorConfigs[ed.config] : displayConfigs[ed.config]}</code
								></pre>
						{/if}
					</div>
					<p class="text-xs leading-relaxed text-muted-foreground">
						Key: <code class="rounded bg-muted px-1 font-mono text-xs">{ed.key}</code> — {ed.note}
					</p>
				</Tabs.Content>
			{/each}
		</Tabs.Root>
	</div>
{:else}
	<p class="text-sm text-muted-foreground">
		Create an API key above to unlock the one-line installer and per-editor configs.
	</p>
{/if}
