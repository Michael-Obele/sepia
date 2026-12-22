<script lang="ts">
	import { Database, Search, RefreshCw, Layers, Zap, Shield, MessagesSquare } from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import ToolBreadth from '$lib/components/landing/tool-breadth.svelte';

	const features = [
		{
			icon: Database,
			title: 'Knowledge graph',
			desc: 'Entities, weighted relations, and memories with importance scoring — structured like how your brain actually works.',
			color: 'text-brand'
		},
		{
			icon: Search,
			title: 'Unified search',
			desc: 'Keyword + metadata search across everything. BFS graph traversal from any entity. Find what your AI stored.',
			color: 'text-info'
		},
		{
			icon: RefreshCw,
			title: 'Self-maintaining',
			desc: 'Decay scoring, deduplication, and purge — pure SQL, no LLM calls. The prune_memories tool keeps your graph clean.',
			color: 'text-warning'
		},
		{
			icon: Layers,
			title: 'Namespaced',
			desc: "Isolate memory into spaces — per project, per client, per context. Your AI knows which world it's in.",
			color: 'text-brand'
		},
		{
			icon: Zap,
			title: 'Zero-reminder recall',
			desc: "Server instructions auto-injected into your AI's system prompt. Your agents remember without you asking.",
			color: 'text-info'
		},
		{
			icon: Shield,
			title: 'Self-hosted',
			desc: 'Your data stays on your infrastructure. No SaaS dependency. Bearer token for editors, OAuth for web AIs.',
			color: 'text-success'
		}
	];

	const tools = [
		'manage_entity',
		'manage_memory',
		'manage_namespace',
		'manage_relation',
		'search',
		'wake',
		'prune_memories'
	];
</script>

<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="mx-auto max-w-2xl text-center">
			<h2
				class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
				style="letter-spacing: -0.03em"
			>
				Everything your AI needs to remember.
			</h2>
			<p class="mt-4 text-lg text-muted-foreground">
				Not a chat log. Not a JSONL file. A real knowledge graph with search, traversal, and
				maintenance — plus conversation ingest, so your next AI picks up a distilled digest, not a
				transcript dump.
			</p>
		</div>

		<div class="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
			<!-- Featured: conversation ingest — the headline new capability -->
			<div
				class="relative overflow-hidden rounded-xl border border-brand/30 bg-card p-6 sm:col-span-2 lg:col-span-3"
			>
				<Badge class="mb-4 bg-brand/10 text-brand hover:bg-brand/10">New</Badge>
				<div class="flex items-start gap-4">
					<div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/15">
						<MessagesSquare class="size-5 text-brand" />
					</div>
					<div>
						<h3 class="text-base font-semibold text-foreground">Conversation ingest</h3>
						<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
							Tell any AI “save this conversation” — Sepia distills it into a digest of decisions,
							preferences, and open questions. Switch to another AI and resume exactly where you
							left off. No re-explaining.
						</p>
					</div>
				</div>
			</div>

			{#each features as f (f.title)}
				<div
					class="group relative rounded-xl border border-border/50 bg-card/50 p-6 transition-colors hover:border-border hover:bg-card"
				>
					<div class="mb-4 flex size-10 items-center justify-center rounded-lg bg-muted/50">
						<f.icon class="size-5 {f.color}" />
					</div>
					<h3 class="text-base font-semibold text-foreground">{f.title}</h3>
					<p class="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
				</div>
			{/each}
		</div>

		<div class="mt-20 grid items-center gap-12 lg:grid-cols-2">
			<div>
				<h3
					class="text-2xl font-semibold tracking-tight text-foreground"
					style="letter-spacing: -0.03em"
				>
					Seven tools. One server.
				</h3>
				<p class="mt-3 text-muted-foreground">
					25 operations across 7 MCP tools. Rich CRUD for entities, memories, and namespaces — plus
					focused search, traversal, and maintenance. All pure SQL, no LLM calls.
				</p>
				<div class="mt-6 flex flex-wrap gap-2">
					{#each tools as tool (tool)}
						<Badge variant="outline" class="font-mono">{tool}</Badge>
					{/each}
				</div>
			</div>
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<ToolBreadth />
			</div>
		</div>
	</div>
</section>
