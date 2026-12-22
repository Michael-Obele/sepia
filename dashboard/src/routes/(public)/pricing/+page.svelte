<script lang="ts">
	import { CircleCheck } from '@lucide/svelte';
	import * as Alert from '$lib/components/ui/alert/index.js';
	import { toast } from 'svelte-sonner';
	import { createCheckout } from '$lib/remote/index.js';
	import { openCheckout } from '$lib/lemon';
	import { confirmPayment } from '$lib/payment-confirm';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import PricingHeader from '$lib/components/landing/pricing-header.svelte';
	import PricingPlans from '$lib/components/landing/pricing-plans.svelte';
	import PricingVocabulary from '$lib/components/landing/pricing-vocabulary.svelte';
	import PricingComparison from '$lib/components/landing/pricing-comparison.svelte';
	import PricingAnchor from '$lib/components/landing/pricing-anchor.svelte';
	import PricingFaq from '$lib/components/landing/pricing-faq.svelte';
	import PricingCta from '$lib/components/landing/pricing-cta.svelte';

	let { data } = $props();
	// $derived, not const, so sign-in or invalidateAll() refreshes the CTA.
	const authed = $derived(Boolean(data.user));
	// The visitor's actual plan: pricing must never sell Pro to a Pro.
	const myPlan = $derived(data.user?.plan ?? 'free');

	let billing = $state<'annual' | 'monthly'>('annual');
	/** Period currently opening a checkout, which drives that button's spinner. */
	let starting = $state<'annual' | 'monthly' | null>(null);
	/** Durable payment confirmation: the banner outlives the toast. */
	let paymentConfirmed = $state(false);

	/**
	 * Start the Lemon Squeezy checkout for the billing period on screen.
	 * Every branch of openCheckout is handled: a dismissed overlay and one
	 * that never opened must not look identical to the customer.
	 */
	async function startCheckout(period: 'annual' | 'monthly') {
		if (starting) return;
		starting = period;
		try {
			const { url } = await createCheckout(period);
			const outcome = await openCheckout(url);
			switch (outcome.status) {
				case 'completed':
					// Claim success only once a server read shows the flipped plan.
					paymentConfirmed = await confirmPayment();
					break;
				case 'dismissed':
					// Normal: they changed their mind.
					break;
				case 'redirected':
					toast.loading('Taking you to secure checkout…');
					break;
				case 'failed':
					toast.error(outcome.reason || 'Could not start checkout');
					break;
			}
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Could not start checkout');
		} finally {
			starting = null;
		}
	}

	// /app/settings/plan handles the LS success redirect; this covers any
	// fallback path that lands here. Drop the param so refresh does not re-toast.
	let checkoutHandled = $state(false);
	$effect(() => {
		if (checkoutHandled) return;
		if (!authed) return;
		if (page.url.searchParams.get('checkout') !== 'success') return;
		checkoutHandled = true;
		void (async () => {
			paymentConfirmed = await confirmPayment();
			const url = new URL(page.url);
			url.searchParams.delete('checkout');
			await goto(url, { replaceState: true, keepFocus: true });
		})();
	});
</script>

<svelte:head>
	<title>Sepia — Pricing</title>
	<meta
		name="description"
		content="Sepia Hosted — one memory graph for every AI you use. Free: 2 Web AI connections (editors unlimited), 1,000 memories. Pro at $50/yr (≈ $4.17/mo) — unlimited Web AI connections. Locked-in beta pricing, export everything, cancel anytime. Self-host free forever."
	/>
</svelte:head>

{#if paymentConfirmed}
	<!-- Durable proof of purchase, outliving the success toast. -->
	<div class="mx-auto max-w-5xl px-4 pt-6">
		<Alert.Root class="border-success/30 bg-success/10">
			<CircleCheck />
			<Alert.Title>You’re on Pro — payment confirmed</Alert.Title>
			<Alert.Description>
				100 namespaces, 1,000,000 memories and unlimited Web AI connections are live on your
				account.
				<a
					href="/app/settings/plan"
					class="font-medium text-foreground underline underline-offset-4">Manage your plan</a
				>
			</Alert.Description>
		</Alert.Root>
	</div>
{/if}

<PricingHeader bind:billing />
<PricingPlans {billing} {authed} {myPlan} {starting} onCheckout={startCheckout} />
<PricingVocabulary />
<PricingComparison />
<PricingAnchor />
<PricingFaq />
<PricingCta />
