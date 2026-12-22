<script lang="ts">
	import {
		Infinity,
		ArrowRight,
		Download,
		Globe,
		Gauge,
		Rocket,
		Shield,
		LayoutDashboard,
		Code,
		ShieldCheck,
		Server,
		KeyRound,
		CreditCard
	} from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import favicon from '$lib/assets/favicon.svg?no-inline';
	import HeroGraph from '$lib/components/landing/hero-graph.svelte';

	let { authed }: { authed: boolean } = $props();
</script>

<!-- Hero -->
<section class="relative flex min-h-screen items-center overflow-hidden px-4 py-24">
	<div
		class="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-14 lg:grid-cols-[1fr_1.1fr]"
	>
		<div>
			<div class="mb-6 flex items-center gap-3">
				<div
					class="flex size-16 items-center justify-center rounded-2xl bg-brand/15 ring-1 ring-brand/25"
				>
					<img src={favicon} alt="" class="size-8" />
				</div>
				<Badge class="gap-1.5 bg-success/10 py-1.5 text-success hover:bg-success/10">
					<Infinity class="size-3.5" /> Free to self-host · Free tier forever
				</Badge>
			</div>

			<p
				class="mb-4 flex items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase"
			>
				<span class="size-1.5 rounded-full bg-success"></span>
				OAuth 2.1 · ChatGPT + Grok support · Conversation ingest
			</p>

			<h1
				class="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl"
				style="letter-spacing: -0.03em"
			>
				One memory server.<br />Every AI you use.
			</h1>

			<p class="mt-5 max-w-xl text-lg text-muted-foreground sm:text-xl">
				Every new session, your AI starts from zero. Sepia gives
				<span class="font-medium text-foreground">Grok, ChatGPT, Claude, and your editor</span>
				one shared knowledge graph — connect in 60 seconds, install in one line, and your AI never forgets.
				Switching AIs mid-task? Sepia ingests the conversation and the next model resumes with a distilled
				digest — decisions, preferences, open questions.
			</p>

			<div class="mt-8 flex flex-wrap items-center gap-3">
				{#if authed}
					<Button href="/app" size="lg" class="gap-2 px-6 shadow-lg shadow-brand/20">
						<LayoutDashboard class="size-4" /> Open dashboard <ArrowRight class="size-4" />
					</Button>
					<Button href="#install" variant="outline" size="lg" class="gap-2 px-6">
						<Download class="size-4" /> Install in one line
					</Button>
				{:else}
					<Button href="#install" size="lg" class="gap-2 px-6">
						<Download class="size-4" /> Install in one line <ArrowRight class="size-4" />
					</Button>
					<Button href="/app/connect" variant="outline" size="lg" class="gap-2 px-6">
						<Globe class="size-4" /> Connect an AI
					</Button>
				{/if}
			</div>
			{#if authed}
				<p class="mt-3 flex items-center gap-1.5 text-xs text-success">
					<span class="size-1.5 rounded-full bg-success"></span>
					You're signed in — your memory graph is one click away.
				</p>
			{/if}

			<div class="mt-10 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
				<Badge variant="secondary" class="gap-1 font-mono">
					<Globe class="size-3" /> 12 AI tools
				</Badge>
				<span class="text-border">·</span>
				<Badge variant="secondary" class="gap-1 font-mono">
					<Gauge class="size-3" /> 7 MCP tools
				</Badge>
				<span class="text-border">·</span>
				<Badge variant="secondary" class="gap-1 font-mono">
					<Rocket class="size-3" /> 60-second setup
				</Badge>
				<span class="text-border">·</span>
				<Badge variant="secondary" class="gap-1 font-mono">
					<Shield class="size-3" /> Self-hosted
				</Badge>
			</div>
		</div>

		<div class="relative">
			<HeroGraph />
		</div>
	</div>

	<!-- Scroll hint -->
	<div class="absolute bottom-8 left-1/2 -translate-x-1/2 text-muted-foreground">
		<svg
			width="20"
			height="20"
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			stroke-width="1.5"
		>
			<path d="M10 4v12M5 11l5 5 5-5" />
		</svg>
	</div>
</section>

<!-- Trust strip -->
<section class="border-y border-border/50">
	<div
		class="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-5 text-sm text-muted-foreground"
	>
		<a
			href="https://github.com/Michael-Obele/sepia"
			target="_blank"
			rel="noopener"
			class="flex items-center gap-2 transition-colors hover:text-foreground"
		>
			<Code class="size-4 text-brand" />
			Open source on GitHub
		</a>
		<span class="flex items-center gap-2">
			<ShieldCheck class="size-4 text-success" /> No third-party analytics
		</span>
		<span class="flex items-center gap-2">
			<Server class="size-4 text-brand" /> Self-hosted — your data stays yours
		</span>
		<span class="flex items-center gap-2">
			<KeyRound class="size-4 text-warning" /> Self-host without an account
		</span>
		<span class="flex items-center gap-2">
			<CreditCard class="size-4 text-brand" /> Hosted: free tier, no card
		</span>
	</div>
</section>
