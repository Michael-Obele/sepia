<script lang="ts">
	import { Globe, Info, Monitor } from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
</script>

<!-- What counts? vocabulary and disambiguation -->
<section class="relative px-4 pt-6 pb-4">
	<div class="mx-auto max-w-5xl">
		<div class="rounded-2xl border border-border/60 bg-card/30 p-6 sm:p-7">
			<div class="flex items-center gap-2">
				<Badge variant="outline" class="font-mono text-xs tracking-wider uppercase"
					>What counts?</Badge
				>
				<span class="text-xs text-muted-foreground">Web AI vs AI editor — the only distinction</span
				>
			</div>
			<h3 class="mt-3 text-lg font-semibold tracking-tight">What counts as a Web AI connection?</h3>
			<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
				A <span class="font-medium text-foreground">Web AI connection</span> is one AI account you
				connect via OAuth — ChatGPT, Claude (web), Grok, Gemini, Perplexity, Le Chat. Each account
				you authorize counts as one. Free includes
				<span class="font-medium text-foreground">2</span>, Pro is
				<span class="font-medium text-foreground">unlimited</span>.
			</p>
			<div class="mt-5 grid gap-4 sm:grid-cols-2">
				<div class="rounded-xl border border-border/50 bg-muted/20 p-4">
					<div class="flex items-center gap-2 text-sm font-medium">
						<Globe class="size-4 text-brand" /> Web AI connections
						<Badge class="ml-auto bg-warning/15 text-warning">Counted</Badge>
					</div>
					<p class="mt-2 text-xs leading-relaxed text-muted-foreground">
						Connected via OAuth. Each account = 1 connection. Local apps (LM Studio, Cursor) are
						free. Shown in your dashboard and enforced at the plan limit.
					</p>
					<div class="mt-3 flex flex-wrap gap-1.5">
						{#each ['ChatGPT', 'Claude web', 'Grok', 'Gemini', 'Perplexity', 'Le Chat'] as name (name)}
							<Badge variant="secondary" class="text-xs font-normal">{name}</Badge>
						{/each}
					</div>
				</div>
				<div class="rounded-xl border border-success/25 bg-success/5 p-4">
					<div class="flex items-center gap-2 text-sm font-medium">
						<Monitor class="size-4 text-success" /> AI editors
						<Badge class="ml-auto bg-success/15 text-success">Unlimited — never counted</Badge>
					</div>
					<p class="mt-2 text-xs leading-relaxed text-muted-foreground">
						Connected with a bearer token (MCP). Use as many as you want on any plan — they share
						the same graph and never affect your Web AI count.
					</p>
					<div class="mt-3 flex flex-wrap gap-1.5">
						{#each ['Claude Code', 'Cursor', 'Copilot', 'Codex', 'Zed', 'OpenCode'] as name (name)}
							<Badge variant="secondary" class="text-xs font-normal">{name}</Badge>
						{/each}
					</div>
				</div>
			</div>
			<p class="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
				<Info class="mt-0.5 size-3.5 shrink-0" />
				<span
					>Tip: you can swap Web AI providers anytime — disconnect one, connect another. It still
					counts as 1.</span
				>
			</p>
		</div>
	</div>
</section>
