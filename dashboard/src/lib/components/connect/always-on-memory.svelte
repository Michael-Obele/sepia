<script lang="ts">
	import { Zap, Layers, FileText, Shield, CircleCheck } from '@lucide/svelte';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';

	let { mcpUrl }: { mcpUrl: string } = $props();
</script>

<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2 text-base">
			<Zap class="size-4" /> Always-on memory
		</CardTitle>
		<CardDescription>
			Three channels make your AI remember without being asked. The installer sets up all three — or
			copy the files yourself.
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-4">
		<div class="grid gap-3 sm:grid-cols-3">
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<div
					class="mb-2 flex size-7 items-center justify-center rounded-md bg-muted ring-1 ring-border"
				>
					<Layers class="size-3.5 text-muted-foreground" />
				</div>
				<p class="text-sm font-semibold text-foreground">1. Skill (on-demand)</p>
				<p class="mt-1 text-xs leading-relaxed text-muted-foreground">
					Extended guide: tool schemas, examples. Loaded when memory is relevant.
				</p>
			</div>
			<div class="rounded-xl border border-border bg-muted/40 p-4">
				<div
					class="mb-2 flex size-7 items-center justify-center rounded-md bg-primary/10 ring-1 ring-primary/20"
				>
					<FileText class="size-3.5 text-primary" />
				</div>
				<p class="text-sm font-semibold text-foreground">2. Always-on (every session)</p>
				<p class="mt-1 text-xs leading-relaxed text-muted-foreground">
					Injected into the system prompt. Forces <code
						class="rounded bg-muted px-1 font-mono text-xs">search</code
					> before work, persist after.
				</p>
			</div>
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<div
					class="mb-2 flex size-7 items-center justify-center rounded-md bg-muted ring-1 ring-border"
				>
					<Shield class="size-3.5 text-muted-foreground" />
				</div>
				<p class="text-sm font-semibold text-foreground">3. MCP server</p>
				<p class="mt-1 text-xs leading-relaxed text-muted-foreground">
					7 tools over Streamable HTTP at <code class="font-mono text-xs">{mcpUrl}</code>
				</p>
			</div>
		</div>

		<div
			class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-card/30 p-4 text-sm"
		>
			<div class="flex items-center gap-2">
				<CircleCheck class="size-4 shrink-0 text-muted-foreground" />
				<span class="font-medium text-foreground">Verify</span>
				<span class="text-muted-foreground"
					>— restart editor, ask “what do you know about my project?”</span
				>
			</div>
			<span class="text-xs text-muted-foreground"
				>Expect: <code class="rounded bg-muted px-1 font-mono text-xs">From your memory: ...</code> without
				you prompting “use sepia”.</span
			>
		</div>
	</CardContent>
</Card>
