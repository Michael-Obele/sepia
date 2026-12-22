<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import * as Accordion from '$lib/components/ui/accordion/index.js';

	const faqs = [
		{
			q: 'What is a Web AI connection?',
			a: 'A Web AI connection is one AI account you connect to Sepia via OAuth — like ChatGPT, Claude (web), Grok, Gemini, Perplexity, or Le Chat. Each account you authorize counts as one connection, so two accounts of the same provider (a personal and a work Grok, say) count as two. Free includes 2, Pro is unlimited.'
		},
		{
			q: 'Do AI editors count toward my connection limit?',
			a: 'No — never. AI editors (Claude Code, Cursor, Muse, Codex, Zed, OpenCode) connect with a bearer token, not OAuth, and are unlimited on every plan. Only web AIs count.'
		},
		{
			q: 'What happens when I hit my Web AI connection limit?',
			a: 'You’ll be asked to upgrade to Pro or disconnect an existing Web AI before adding another. Reads, search, and export are never blocked — only adding a new Web AI is paused.'
		},
		{
			q: 'Can I change my connected Web AI provider?',
			a: 'Yes, anytime in your dashboard. Disconnect one Web AI and connect another — it still counts as 1. No extra charge, no waiting period.'
		},
		{
			q: 'Are AI editors included on every plan?',
			a: 'Yes. Connect as many AI editors as you want on Free or Pro. They all share the same memory graph, and they never affect your Web AI connection count.'
		},
		{
			q: 'Is self-hosting still free?',
			a: 'Yes — forever, and feature-identical. Sepia is open source. Hosted is the zero-ops option; self-hosted is your escape hatch. We will never break that promise.'
		},
		{
			q: 'What happens when I hit my free limits?',
			a: 'Reads, search, and export are never blocked. Only new writes pause, with a friendly upgrade nudge at ~80% of each limit. Your data stays yours either way.'
		},
		{
			q: 'Can I cancel or delete my account?',
			a: 'Any time, in two clicks. Export everything as JSON first if you want to keep it. No lock-in, no retention games — that is the whole point of this product.'
		},
		{
			q: 'Am I on a countdown trial?',
			a: 'No. The free tier is permanent, not a 14-day clock. We would rather earn your trust than trap you with a deadline.'
		},
		{
			q: 'What does “beta pricing” mean?',
			a: 'Pro is $50/yr ($8/mo) for the life of your subscription — it never goes up for you, and early users are grandfathered through any future changes.'
		},
		{
			q: 'Why is it cheaper than everything else?',
			a: 'One plan, no sales team, infrastructure that costs us single-digit dollars a month per user. We prefer growing trust over margin — that is the only moat a memory product has.'
		}
	];
</script>

<section class="relative border-t border-border/40 px-4 py-24 sm:py-28">
	<div class="mx-auto max-w-5xl">
		<div class="text-center">
			<h2 class="text-3xl font-semibold tracking-tight sm:text-4xl" style="letter-spacing: -0.03em">
				Fair questions.
			</h2>
			<p class="mt-4 text-muted-foreground">Straight answers — same as the product.</p>
		</div>

		<Accordion.Root type="single" class="my-12 space-y-3">
			{#each faqs as faq (faq.q)}
				<Accordion.Item
					value={faq.q}
					class="rounded-xl border bg-card/30 px-5 transition-colors data-[state=closed]:border-transparent data-[state=open]:border-brand/30"
				>
					<Accordion.Trigger
						class="items-center gap-4 hover:no-underline **:data-[slot=accordion-trigger-icon]:hidden"
					>
						{faq.q}
						<Plus
							class="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-45"
						/>
					</Accordion.Trigger>
					<Accordion.Content class="leading-relaxed text-muted-foreground">
						{faq.a}
					</Accordion.Content>
				</Accordion.Item>
			{/each}
		</Accordion.Root>
	</div>
</section>
