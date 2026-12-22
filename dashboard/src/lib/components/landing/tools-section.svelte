<script lang="ts">
	import { ArrowRight, Check, Plug } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';

	const tools = [
		{ name: 'Claude Code', category: 'editor' },
		{ name: 'Cursor', category: 'editor' },
		{ name: 'Copilot', category: 'editor' },
		{ name: 'Codex', category: 'editor' },
		{ name: 'Zed', category: 'editor' },
		{ name: 'OpenCode', category: 'editor' },
		{ name: 'Claude (web)', category: 'web' },
		{ name: 'ChatGPT', category: 'web' },
		{ name: 'Grok', category: 'web' },
		{ name: 'Gemini', category: 'web' },
		{ name: 'Perplexity', category: 'web' },
		{ name: 'Le Chat', category: 'web' }
	];
</script>

<!-- Works with every AI: tools grid + connect steps -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="mx-auto max-w-2xl text-center">
			<Badge variant="outline" class="mb-4 font-mono text-xs tracking-wider uppercase"
				>Online AI + editors</Badge
			>
			<h2
				class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
				style="letter-spacing: -0.03em"
			>
				Works with every AI you use.
			</h2>
			<p class="mt-4 text-muted-foreground">
				Local editors via Bearer token. Web AIs via OAuth 2.1. One memory server, all your tools.
			</p>
		</div>

		<div class="mt-12 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
			{#each tools as tool (tool.name)}
				<div
					class="flex items-center gap-2 rounded-lg border border-border/50 bg-card/30 px-4 py-3 text-sm text-foreground transition-colors hover:border-border hover:bg-card/60"
				>
					<span
						class="size-1.5 rounded-full {tool.category === 'editor' ? 'bg-chart-1' : 'bg-chart-2'}"
					></span>
					{tool.name}
				</div>
			{/each}
		</div>

		<div class="mt-6 flex items-center justify-center gap-4 text-xs text-muted-foreground">
			<span class="flex items-center gap-1.5">
				<span class="size-1.5 rounded-full bg-chart-1"></span> Local editor
			</span>
			<span class="flex items-center gap-1.5">
				<span class="size-1.5 rounded-full bg-chart-2"></span> Web AI
			</span>
		</div>

		<!-- Connect CTA band: the how-to lives on the connect page -->
		<div
			class="relative mt-16 overflow-hidden rounded-2xl border border-brand/25 bg-card p-8 sm:p-10"
		>
			<div
				class="relative flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between"
			>
				<div class="max-w-xl">
					<div class="mb-3 flex items-center gap-2">
						<div
							class="flex size-9 items-center justify-center rounded-lg bg-brand/15 ring-1 ring-brand/25"
						>
							<Plug class="size-4 text-brand" />
						</div>
						<Badge class="bg-success/10 text-success hover:bg-success/10">
							<Check class="size-3" /> 60-second setup
						</Badge>
					</div>
					<h3
						class="text-2xl font-semibold tracking-tight text-foreground"
						style="letter-spacing: -0.03em"
					>
						Connect your AI in 60 seconds.
					</h3>
					<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
						Paste one URL, sign in with your dashboard password, done. Step-by-step guides for
						ChatGPT, Grok, Claude, and every editor — plus your access token, ready to copy.
					</p>
				</div>
				<Button href="/app/connect" size="lg" class="shrink-0 gap-2 px-6">
					<Plug class="size-4" /> Connect an AI <ArrowRight class="size-4" />
				</Button>
			</div>
		</div>
	</div>
</section>
