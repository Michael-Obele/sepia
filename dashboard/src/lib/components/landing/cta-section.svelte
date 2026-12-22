<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
</script>

<!-- Deploy CTA -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-3xl text-center">
		<h2
			class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
			style="letter-spacing: -0.03em"
		>
			Deploy in 10 minutes. Free forever.
		</h2>
		<p class="mx-auto mt-4 max-w-xl text-muted-foreground">
			Deploy the server on any long-running Bun host (Fly.io, Railway, Render, a VPS), the dashboard
			on any SvelteKit host (Netlify, Vercel, Cloudflare Pages), and use any Postgres — free tiers
			included. Your AI gets persistent memory for $0/month.
		</p>

		<!-- Contrast anchor -->
		<div class="mx-auto mt-10 grid max-w-2xl gap-3 text-left sm:grid-cols-3">
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<p class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
					Hosted memory APIs
				</p>
				<p class="mt-1 text-sm text-foreground">Per-seat pricing, your data on their servers</p>
			</div>
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<p class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
					Building your own
				</p>
				<p class="mt-1 text-sm text-foreground">A weekend of work, then maintenance forever</p>
			</div>
			<div class="rounded-xl border border-success/25 bg-success/5 p-4">
				<p class="text-xs font-medium tracking-wider text-success uppercase">Sepia</p>
				<p class="mt-1 text-sm text-foreground">$0/month · 10 minutes · your infrastructure</p>
			</div>
		</div>

		<div class="mx-auto mt-10 max-w-lg rounded-xl border border-border/50 bg-card/50 p-6 text-left">
			<p class="mb-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">
				Quick start
			</p>
			<div class="space-y-1.5 font-mono text-sm">
				<p class="text-muted-foreground">
					<span class="text-brand">$</span> git clone https://github.com/Michael-Obele/sepia
				</p>
				<p class="text-success">→ Clone the repo</p>
				<p class="text-muted-foreground">
					<span class="text-brand">$</span> bun install
				</p>
				<p class="text-success">→ Dependencies installed</p>
				<p class="text-muted-foreground">
					<span class="text-brand">$</span> DATABASE_URL=... AUTH_TOKEN=... bun run src/index.ts
				</p>
				<p class="text-success">→ Server running</p>
				<p class="text-muted-foreground">
					<span class="text-brand">$</span> open
					<span class="text-info">https://your-app.example.com/mcp</span>
				</p>
				<p class="text-success">→ Paste this URL into your AI — done</p>
			</div>
		</div>

		<div class="mt-10 flex flex-wrap items-center justify-center gap-3">
			<Button
				href="https://github.com/Michael-Obele/sepia"
				target="_blank"
				rel="noopener"
				size="lg"
				class="gap-2 px-6"
			>
				<ExternalLink class="size-4" /> Read the docs
			</Button>
			<Button href="/app" variant="outline" size="lg" class="gap-2 px-6">
				Try the dashboard <ExternalLink class="size-4" />
			</Button>
		</div>
	</div>
</section>
