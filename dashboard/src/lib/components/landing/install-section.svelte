<script lang="ts">
	import { ArrowRight, Check, Copy, Terminal } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';

	const INSTALL_URL = 'https://sepia.fly.dev/install';

	let copied = $state('');
	async function copy(text: string, key: string) {
		await navigator.clipboard.writeText(text);
		copied = key;
		setTimeout(() => (copied = ''), 1500);
	}
</script>

<!-- Install in one line: the per-editor guide lives on the connect page -->
<section id="install" class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="mx-auto max-w-2xl text-center">
			<Badge variant="outline" class="mb-4 font-mono text-xs tracking-wider uppercase"
				>Always-on memory</Badge
			>
			<h2
				class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
				style="letter-spacing: -0.03em"
			>
				Install once.<br />Every editor remembers forever.
			</h2>
			<p class="mt-4 text-lg text-muted-foreground">
				One command installs the <span class="font-medium text-foreground">skill (on-demand)</span>
				+ <span class="font-medium text-foreground">always-on instructions (every session)</span> for
				VS Code, Cursor, OpenCode, and Zed. No reminder prompts.
			</p>
		</div>

		<div class="mx-auto mt-10 max-w-2xl rounded-xl border border-border/50 bg-card/50 p-6">
			<div class="flex items-center gap-2 rounded-lg bg-muted p-3 font-mono text-sm">
				<Terminal class="size-4 shrink-0 text-muted-foreground" />
				<code class="flex-1 truncate text-foreground">curl -fsSL {INSTALL_URL} | bash</code>
				<Button
					variant="ghost"
					size="icon-sm"
					onclick={() => copy(`curl -fsSL ${INSTALL_URL} | bash`, 'oneliner')}
					aria-label="Copy one-liner"
				>
					{#if copied === 'oneliner'}<Check class="size-4 text-success" />{:else}<Copy
							class="size-4"
						/>{/if}
				</Button>
			</div>
			<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
				<p class="text-xs leading-relaxed text-muted-foreground">
					Add <code class="rounded bg-muted px-1 font-mono">SEPIA_TOKEN=YOUR_TOKEN</code> to also patch
					your MCP configs. Hosted tokens rotate on sign-in — re-copy from the dashboard if a connection
					stops working. Per-editor snippets and web-AI guides live on the connect page.
				</p>
				<Button href="/app/connect#editors" variant="outline" size="sm" class="shrink-0 gap-1.5">
					Full per-editor guide <ArrowRight class="size-3.5" />
				</Button>
			</div>
		</div>
	</div>
</section>
