<script lang="ts">
	import { RefreshCw } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { toast } from 'svelte-sonner';
	import { runPruneMemories } from '$lib/remote/index.js';
	import ConfirmDeleteDialog from '$lib/components/confirm-delete-dialog.svelte';
	import SectionCard from './section-card.svelte';
	import type { DataPage } from './types.js';

	let {
		stats,
		onReload
	}: {
		stats?: DataPage['stats'];
		onReload: () => Promise<void>;
	} = $props();

	async function pruneMemories() {
		const res = await runPruneMemories({ confirm: true });
		toast.success('Memories pruned', {
			description: `${res.archived_stale} stale, ${res.archived_duplicates} duplicates archived, ${res.purged} purged`
		});
		await onReload();
	}

	// A destructive sweep behind a bare button goes through the same
	// ConfirmDeleteDialog every other delete uses.
	let pendingDelete = $state<{
		title: string;
		description: string;
		run: () => void | Promise<void>;
	} | null>(null);

	function confirmPrune() {
		pendingDelete = {
			title: 'Prune memories?',
			description:
				'Archives stale and duplicate memories, then permanently purges anything archived over 30 days.',
			run: pruneMemories
		};
	}
</script>

<SectionCard
	description="Archive anything that has gone stale or turned up a duplicate, then purge what has been archived past its window."
	contentClass="space-y-3"
>
	{#snippet title()}<RefreshCw class="size-4" /> Decay sweep{/snippet}
	{#if stats}
		<p class="text-sm">
			<span class="font-semibold tabular-nums">{stats.decay_candidates}</span>
			<span class="text-muted-foreground"> memories will be archived </span>
		</p>
	{/if}
	<Button variant="outline" onclick={confirmPrune} class="min-h-11 gap-1 md:min-h-9">
		<RefreshCw class="size-4" /> Prune memories
	</Button>
</SectionCard>

<ConfirmDeleteDialog
	open={pendingDelete !== null}
	onClose={() => (pendingDelete = null)}
	title={pendingDelete?.title ?? 'Delete this item?'}
	description={pendingDelete?.description ?? ''}
	onConfirm={pendingDelete?.run}
/>
