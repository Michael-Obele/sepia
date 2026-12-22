<script lang="ts">
	import {
		ArrowRight,
		BadgeCheck,
		Check,
		Download,
		Infinity,
		LoaderCircle,
		Lock,
		RefreshCw,
		ShieldCheck
	} from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { buttonVariants } from '$lib/components/ui/button/index.js';

	let {
		billing,
		authed,
		myPlan,
		starting,
		onCheckout
	}: {
		billing: 'annual' | 'monthly';
		authed: boolean;
		myPlan: string;
		starting: 'annual' | 'monthly' | null;
		onCheckout: (period: 'annual' | 'monthly') => void;
	} = $props();

	const plans = [
		{
			name: 'Free',
			bestFor: 'For trying Sepia',
			tagline: 'Start with a real memory graph — not a demo.',
			price: '$0',
			period: 'forever',
			cta: 'Start free — no card',
			variant: 'outline' as const,
			highlight: false,
			features: [
				{ label: '1 namespace', hint: null, emphasis: false },
				{ label: '1,000 memories', hint: null, emphasis: false },
				{
					label: '2 Web AI connections',
					hint: 'AI editors don’t count — connect unlimited editors',
					emphasis: true
				},
				{ label: 'Unlimited reads, search & export', hint: null, emphasis: false },
				{ label: 'Conversation ingest — switch AIs mid-task', hint: null, emphasis: false },
				{ label: 'Self-host free forever, feature-identical', hint: null, emphasis: false }
			]
		},
		{
			name: 'Pro',
			bestFor: 'For everyday AI users',
			tagline: 'One graph for every AI you use.',
			price: '$50',
			period: 'billed annually',
			monthlyPrice: '$8',
			monthlyPeriod: 'billed monthly',
			cta: 'Get Pro',
			variant: 'default' as const,
			highlight: true,
			features: [
				{ label: 'Everything in Free', hint: null, emphasis: false },
				{ label: '100 namespaces', hint: null, emphasis: false },
				{ label: '1,000,000 memories (fair use)', hint: null, emphasis: false },
				{
					label: 'Unlimited Web AI connections',
					hint: 'ChatGPT, Claude web, Grok, Gemini — editors still unlimited',
					emphasis: true
				},
				{ label: 'Zero-ops hosting — backups, no cold starts', hint: null, emphasis: false },
				{ label: 'Priority support + early access', hint: null, emphasis: false }
			]
		}
	];
</script>

<!-- Plans -->
<section class="relative px-4 pb-8">
	<div class="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
		{#each plans as plan (plan.name)}
			<div
				class={plan.highlight
					? 'relative flex flex-col rounded-2xl border border-brand/40 bg-card p-7 shadow-xl ring-1 shadow-brand/5 ring-brand/20'
					: 'relative flex flex-col rounded-2xl border border-border/60 bg-card/40 p-7 backdrop-blur-sm'}
			>
				{#if plan.highlight}
					<Badge
						class="absolute -top-3 left-1/2 -translate-x-1/2 gap-1 bg-brand px-3 py-1 text-primary-foreground hover:bg-brand"
					>
						<Lock class="size-3" /> Best value
					</Badge>
				{/if}

				<div class="flex items-center gap-2">
					<h2 class="text-lg font-semibold tracking-tight">{plan.name}</h2>
					{#if plan.highlight}
						<Infinity class="size-4 text-brand" role="img" aria-label="Unlimited" />
					{/if}
					<Badge variant="outline" class="ml-auto font-mono text-xs tracking-wider uppercase"
						>{plan.bestFor}</Badge
					>
				</div>
				<p class="mt-2 text-sm text-muted-foreground">{plan.tagline}</p>

				<div class="mt-6 flex items-baseline gap-2">
					{#if plan.highlight && billing === 'monthly'}
						<span class="font-mono text-5xl font-semibold tracking-tight tabular-nums"
							>{plan.monthlyPrice}</span
						>
						<span class="text-muted-foreground">/month</span>
					{:else if plan.highlight}
						<span class="font-mono text-5xl font-semibold tracking-tight tabular-nums"
							>{plan.price}</span
						>
						<span class="text-muted-foreground">/year</span>
					{:else}
						<span class="font-mono text-4xl font-semibold tracking-tight tabular-nums"
							>{plan.price}</span
						>
						<span class="text-muted-foreground">{plan.period}</span>
					{/if}
				</div>
				{#if plan.highlight}
					<p class="mt-2 text-sm text-muted-foreground">
						{#if billing === 'annual'}
							≈ $4.17/mo · locked in for the life of your subscription
						{:else}
							billed monthly · $4.17/mo when you switch to annual
						{/if}
					</p>
				{:else}
					<p class="mt-2 text-sm text-muted-foreground">No card. No countdown. Just a graph.</p>
				{/if}

				<ul class="mt-7 space-y-3">
					{#each plan.features as feature (feature)}
						<li class="flex items-start gap-2.5 text-sm">
							<Check class="mt-0.5 size-4 shrink-0 text-brand" />
							<span class="text-foreground/90">
								{feature.label}
								{#if feature.hint}
									<span class="block text-xs leading-snug text-muted-foreground"
										>{feature.hint}</span
									>
								{/if}
							</span>
						</li>
					{/each}
				</ul>

				<div class="mt-8 flex flex-1 flex-col justify-end">
					{#if plan.highlight && myPlan !== 'free'}
						<!-- Already Pro: never invite a second purchase. -->
						<div
							class="flex flex-col items-center gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3.5"
						>
							<Badge class="gap-1.5 bg-success/15 text-success ring-1 ring-success/25">
								<BadgeCheck class="size-3.5" /> Your current plan
							</Badge>
							<a
								href="/app/settings/plan"
								class={buttonVariants({ variant: 'outline', size: 'lg' }) + ' w-full gap-2'}
							>
								Manage plan <ArrowRight class="size-4" />
							</a>
						</div>
					{:else if plan.highlight && authed}
						<!-- Signed in: real checkout overlay. Free always goes to /signup. -->
						<button
							type="button"
							disabled={starting !== null}
							onclick={() => onCheckout(billing)}
							class={buttonVariants({ variant: plan.variant, size: 'lg' }) + ' w-full gap-2'}
						>
							{#if starting === billing}
								<LoaderCircle class="size-4 animate-spin" />
								Starting…
							{:else}
								{plan.cta}
								<ArrowRight class="size-4" />
							{/if}
						</button>
					{:else}
						<a
							href="/signup"
							class={buttonVariants({ variant: plan.variant, size: 'lg' }) + ' w-full gap-2'}
						>
							{plan.cta}
							<ArrowRight class="size-4" />
						</a>
					{/if}
					{#if plan.highlight}
						<p class="mt-3 text-center text-xs text-muted-foreground">
							Save $46/yr vs monthly · cancel anytime
						</p>
					{:else}
						<p class="mt-3 text-center text-xs text-muted-foreground">
							Upgrade when you outgrow it — never before
						</p>
					{/if}
				</div>
			</div>
		{/each}
	</div>

	<!-- Risk reversal strip -->
	<div
		class="mx-auto mt-8 flex max-w-5xl flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground"
	>
		<span class="flex items-center gap-2"
			><Download class="size-4 text-brand" /> Export everything</span
		>
		<span class="flex items-center gap-2"
			><ShieldCheck class="size-4 text-brand" /> Private — no third-party analytics</span
		>
		<span class="flex items-center gap-2"
			><RefreshCw class="size-4 text-brand" /> Cancel anytime</span
		>
	</div>
</section>
