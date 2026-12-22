<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import { Progress } from '$lib/components/ui/progress/index.js';
	import type { Target } from './types.js';

	let {
		steps,
		curProgress,
		allDone,
		clientName,
		auth,
		onMarkStep,
		onReset
	}: {
		steps: string[];
		curProgress: boolean[];
		allDone: boolean;
		clientName: string;
		auth: Target['auth'];
		onMarkStep: (idx: number) => void;
		onReset: () => void;
	} = $props();

	const completedCount = $derived(curProgress.filter(Boolean).length);
	const progressPct = $derived(Math.round((completedCount / steps.length) * 100));
</script>

<!-- Goal gradient: progress ticks as you copy, so it is never stuck at 25%. -->
<Card class={allDone ? 'border-primary/30 bg-primary/5' : ''}>
	<CardContent class="p-4">
		<div class="flex items-center justify-between gap-3">
			<p class="text-xs font-medium {allDone ? 'text-primary' : 'text-foreground'}">
				{#if allDone}
					All done — {completedCount} of {steps.length} complete
				{:else}
					{completedCount} of {steps.length} complete — {progressPct}%
				{/if}
			</p>
			<span class="text-xs text-muted-foreground">{clientName} · {auth}</span>
		</div>
		<Progress value={progressPct} max={100} class="mt-3 h-2 [&>div]:bg-primary" />
		<div class="mt-3 flex flex-wrap items-center gap-2 sm:gap-3">
			{#each steps as step, i (step)}
				{@const done = curProgress[i]}
				<div class="flex items-center gap-2 sm:gap-3">
					<button
						type="button"
						onclick={() => onMarkStep(i)}
						aria-label="{done ? 'Completed: ' : 'Mark complete: '}{step}"
						aria-pressed={done}
						class="flex min-h-11 items-center gap-2 rounded-full px-2 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-6 md:px-1 md:py-0.5 {done
							? 'text-foreground'
							: 'text-muted-foreground hover:text-foreground'}"
					>
						<div
							class="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium transition-all {done
								? 'bg-primary text-primary-foreground shadow-sm shadow-primary/20'
								: i === 0
									? 'bg-primary text-primary-foreground'
									: 'bg-muted text-muted-foreground'}"
						>
							{#if done}<Check class="size-3.5" />{:else if i === 0}<Check
									class="size-3.5"
								/>{:else}{i + 1}{/if}
						</div>
						<span
							class="text-xs {done
								? 'font-medium line-through decoration-primary/40'
								: i === 0
									? 'font-medium'
									: ''}">{step}</span
						>
					</button>
					{#if i < steps.length - 1}
						<div
							class="h-px w-4 bg-border sm:w-8 {curProgress[i] && curProgress[i + 1]
								? 'bg-primary/40'
								: curProgress[i]
									? 'bg-primary/20'
									: ''}"
						></div>
					{/if}
				</div>
			{/each}
		</div>
		<div class="mt-3 flex flex-wrap items-center gap-2">
			<p class="text-xs text-muted-foreground">
				{#if allDone}
					<span class="text-primary">
						{clientName} is ready — restart your AI and verify below.</span
					>
				{:else}
					Copy the URL and instructions below — each copy ticks the next step. Tap any step to
					toggle it.
				{/if}
			</p>
			{#if completedCount > 1}
				<button
					type="button"
					onclick={onReset}
					class="ml-auto inline-flex min-h-11 items-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground md:min-h-6"
					>Reset</button
				>
			{/if}
		</div>
	</CardContent>
</Card>
