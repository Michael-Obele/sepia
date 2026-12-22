<script lang="ts">
	import {
		Plus,
		Trash2,
		Archive,
		ArchiveRestore,
		Search,
		Star,
		SlidersHorizontal,
		LoaderCircle,
		RotateCcw
	} from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { toast } from 'svelte-sonner';
	import {
		getMemoriesPage,
		getMemoryList,
		removeMemory,
		updateMemoryData
	} from '$lib/remote/index.js';
	import { fresh } from '$lib/fresh.js';
	import { timeAgo, importancePct, TYPE_BADGE, truncate } from '$lib/format.js';
	import MemoryFormDialog from '$lib/components/memory-form-dialog.svelte';
	import ConfirmDeleteDialog from '$lib/components/confirm-delete-dialog.svelte';
	import SectionTabs from '$lib/components/section-tabs.svelte';
	import { page } from '$app/state';
	import { MEMORY_TYPES, ALWAYS_TAG } from '@sepia/shared/types';
	import { useSearchParams } from 'runed/kit';
	import { memoriesSearchSchema, SEARCH_PARAMS_OPTIONS } from '$lib/search-params.js';
	import { memoryTabs } from '$lib/section-tabs.js';

	let { data } = $props();
	const isAuthed = () => Boolean(data.user);

	// URL-backed filters — validated with valibot, restored on back/forward.
	const params = useSearchParams(memoriesSearchSchema, SEARCH_PARAMS_OPTIONS);

	// Draft filters: the URL changes only on Apply/Reset, so it never claims a
	// filter the rows below do not reflect.
	let draftQ = $state(params.q);
	let draftType = $state(params.type);
	let draftNamespace = $state(params.namespace);
	let draftMinImportance = $state(params.minImportance);
	let draftArchived = $state(params.archived);

	// Pull URL changes (back/forward, reset) into the drafts. Typing only
	// touches the drafts, so this never clobbers what is being typed.
	$effect(() => {
		draftQ = params.q;
		draftType = params.type;
		draftNamespace = params.namespace;
		draftMinImportance = params.minImportance;
		draftArchived = params.archived;
	});

	/** Page size for the list. Fixed — the UI has no "per page" control. */
	const PAGE_SIZE = 20;

	/** The one shape this page renders: the list plus the namespace dropdown. */
	type MemoriesPage = Awaited<ReturnType<typeof getMemoriesPage>>;

	/** Query args for the current URL filters, starting at `offset`. */
	function args(offset = 0) {
		return {
			q: params.q || undefined,
			type: params.type === 'all' ? undefined : params.type,
			namespace: params.namespace === 'all' ? undefined : params.namespace,
			archived: params.archived,
			importance_min: params.minImportance > 0 ? params.minImportance : undefined,
			limit: PAGE_SIZE,
			offset
		};
	}

	// AWAITED DURING SSR — see the note in `entities/+page.svelte`. A query called
	// on the server runs in-process in this same request (reusing the session the
	// root layout resolved) and its result is serialised into the payload, so the
	// rows are in the HTML and the browser makes NO initial data request.
	// `getMemoriesPage` is ONE Neon HTTP round trip (list + namespaces).
	const initialPage = isAuthed() ? await getMemoriesPage(args()) : { memories: [], namespaces: [] };

	let view = $state<MemoriesPage>(initialPage);
	let memories = $derived(view.memories);
	const namespaceList = $derived(view.namespaces.map((n) => n.name));
	let loading = $state(false);
	let loadingMore = $state(false);
	let hasMore = $state(initialPage.memories.length >= PAGE_SIZE);
	let error = $state('');

	let showCreate = $state(false);

	// Delete confirmation — the dialog gates the actual delete.
	let pendingDelete = $state<{
		title: string;
		description: string;
		run: () => void | Promise<void>;
	} | null>(null);

	// Guard against out-of-order responses when filters change mid-flight.
	let loadSeq = 0;

	async function load() {
		const seq = ++loadSeq;
		loading = true;
		error = '';
		try {
			const next = await fresh(getMemoriesPage(args()));
			if (seq !== loadSeq) return;
			view = next;
			hasMore = next.memories.length >= PAGE_SIZE;
		} catch (e) {
			if (seq !== loadSeq) return;
			error = (e as Error)?.message ?? 'Failed to load memories';
		} finally {
			if (seq === loadSeq) loading = false;
		}
	}

	async function loadMore() {
		if (loadingMore) return;
		loadingMore = true;
		error = '';
		try {
			// Lean read, and no namespaces — a page append doesn't need the
			// dropdown options again.
			const next = await fresh(getMemoryList(args(memories.length)));
			view.memories = [...view.memories, ...next];
			hasMore = next.length >= PAGE_SIZE;
		} catch (e) {
			error = (e as Error)?.message ?? 'Failed to load more memories';
		} finally {
			loadingMore = false;
		}
	}

	async function del(id: string) {
		try {
			await removeMemory(id);
			toast.success('Memory deleted');
		} finally {
			// Refresh even on failure so a stale card (row already gone) reconciles.
			load();
		}
	}

	async function toggleArchive(m: { id: string; archived: boolean | null }) {
		await updateMemoryData([String(m.id), { archived: !m.archived }]);
		toast.success(m.archived ? 'Restored from archive' : 'Archived');
		load();
	}

	/** Elevate ⇄ demote: flip `always` on the card's OWN tag set (updates REPLACE tags). */
	async function toggleRule(m: { id: string; tags?: string[] | null }) {
		const tags = m.tags ?? [];
		const has = tags.includes(ALWAYS_TAG);
		await updateMemoryData([
			String(m.id),
			{ tags: has ? tags.filter((t) => t !== ALWAYS_TAG) : [...tags, ALWAYS_TAG] }
		]);
		toast.success(
			has ? 'Removed from the briefing' : 'Elevated to a standing rule — loads in every AI session'
		);
		load();
	}

	// Open the create dialog when navigated with ?new=1, then strip the param
	// (preserving any active filter params in the URL).
	$effect(() => {
		if (page.url.searchParams.get('new') === '1') {
			showCreate = true;
			const sp = new URLSearchParams(page.url.searchParams);
			sp.delete('new');
			const qs = sp.toString();
			history.replaceState(null, '', qs ? `${page.url.pathname}?${qs}` : page.url.pathname);
		}
	});

	// No onMount load: the first page of rows was awaited during SSR above.
	// Searches run on Enter/Apply — typing only updates the URL, never the
	// results.

	function resetFilters() {
		params.reset();
		draftQ = '';
		draftType = 'all';
		draftNamespace = 'all';
		draftMinImportance = 0;
		draftArchived = false;
		load();
	}

	/** Commit the drafts to the URL, then fetch. One source of truth for both. */
	function applyFilters() {
		params.q = draftQ.trim();
		params.type = draftType;
		params.namespace = draftNamespace;
		params.minImportance = draftMinImportance;
		params.archived = draftArchived;
		load();
	}

	/** Filters the current rows reflect (the applied URL state). */
	const activeFilters = $derived.by(() => {
		const parts: string[] = [];
		if (params.q) parts.push(`“${params.q}”`);
		if (params.type !== 'all') parts.push(`type ${params.type}`);
		if (params.namespace !== 'all') parts.push(`namespace ${params.namespace}`);
		if (params.minImportance > 0)
			parts.push(`importance ≥ ${Math.round(params.minImportance * 100)}%`);
		if (params.archived) parts.push('archived');
		return parts;
	});
</script>

<svelte:head><title>Sepia — Memories</title></svelte:head>

<div class="space-y-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold tracking-tight">Memories</h1>
			<p class="text-sm text-muted-foreground">Browse and manage knowledge fragments.</p>
		</div>
		<Button onclick={() => (showCreate = true)}>
			<Plus class="size-4" /> New memory
		</Button>
	</div>

	<SectionTabs items={memoryTabs} label="Memory views" />

	<Card>
		<CardHeader class="pb-3">
			<CardTitle class="flex items-center gap-2 text-base">
				<SlidersHorizontal class="size-4" /> Filters
			</CardTitle>
			<p class="text-sm text-muted-foreground">Refine by text, type, namespace and importance.</p>
		</CardHeader>
		<CardContent class="space-y-4">
			<!-- Search row -->
			<div class="relative">
				<Search
					class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					bind:value={draftQ}
					placeholder="Filter by text…"
					class="w-full pl-9"
					aria-label="Filter by text"
					onkeydown={(e) => {
						if (e.key === 'Enter') applyFilters();
					}}
				/>
			</div>
			<!-- Controls row: fixed-width selects + actions -->
			<div class="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
				<div class="flex flex-wrap items-end gap-3">
					<div class="flex min-w-0 flex-col gap-1.5">
						<label for="filter-type" class="text-xs font-medium text-muted-foreground"
							>Memory type</label
						>
						<Select.Root type="single" bind:value={draftType}>
							<Select.Trigger
								id="filter-type"
								class="h-9 w-full min-w-40 shrink-0 justify-between sm:w-auto"
								aria-label="Memory type filter"
							>
								{draftType === 'all' ? 'All types' : draftType}
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="all" label="All types" />
								{#each MEMORY_TYPES as t (t)}
									<Select.Item value={t} label={t} />
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
					<div class="flex min-w-0 flex-col gap-1.5">
						<label for="filter-ns" class="text-xs font-medium text-muted-foreground"
							>Namespace</label
						>
						<Select.Root type="single" bind:value={draftNamespace}>
							<Select.Trigger
								id="filter-ns"
								class="h-9 w-full min-w-45 shrink-0 justify-between sm:w-auto"
								aria-label="Namespace filter"
							>
								{draftNamespace === 'all' ? 'All namespaces' : draftNamespace}
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="all" label="All namespaces" />
								{#each namespaceList as n (n)}
									<Select.Item value={n} label={n} />
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
					<div class="flex min-w-0 flex-col gap-1.5">
						<label for="filter-imp" class="text-xs font-medium text-muted-foreground"
							>Importance</label
						>
						<select
							id="filter-imp"
							bind:value={draftMinImportance}
							class="h-9 w-full min-w-40 shrink-0 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none sm:w-auto"
							aria-label="Minimum importance"
						>
							<option value={0}>Any importance</option>
							<option value={0.3}>≥ 30%</option>
							<option value={0.5}>≥ 50%</option>
							<option value={0.7}>≥ 70%</option>
							<option value={0.9}>≥ 90%</option>
						</select>
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-3 xl:justify-end">
					<label
						for="filter-archived"
						class="flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm shadow-xs transition-colors has-data-[state=checked]:bg-muted"
					>
						<Switch id="filter-archived" bind:checked={draftArchived} />
						<span>Show archived</span>
					</label>
					<Button
						variant="default"
						onclick={applyFilters}
						class="h-9 shrink-0 px-5 font-medium shadow-xs"
						aria-label="Apply filters"
					>
						<Search class="size-4" />
						Apply
					</Button>
					<Button
						variant="outline"
						onclick={resetFilters}
						class="h-9 shrink-0 px-5 font-medium shadow-xs"
						aria-label="Reset filters"
					>
						<RotateCcw class="size-4" />
						Reset
					</Button>
				</div>
			</div>
		</CardContent>
	</Card>

	{#if error}
		<p class="text-sm text-destructive">{error}</p>
	{/if}

	{#if loading}
		<div class="space-y-2">
			{#each [0, 1, 2, 3, 4] as _, i (i)}
				<Skeleton class="h-20 w-full" />
			{/each}
		</div>
	{:else if memories.length === 0}
		<Card>
			<CardContent
				class="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground"
			>
				<p>No memories match these filters.</p>
				{#if activeFilters.length > 0}
					<Button variant="outline" onclick={resetFilters}>
						<RotateCcw class="size-4" /> Clear filters
					</Button>
				{/if}
			</CardContent>
		</Card>
	{:else}
		<div class="space-y-2">
			<p class="text-xs text-muted-foreground">
				Showing {memories.length} memories{hasMore
					? ' — load more to see the rest'
					: ''}{#if activeFilters.length}
					matching {activeFilters.join(' · ')}{/if}
			</p>
			{#each memories as m (m.id)}
				<Card>
					<CardContent class="p-4">
						<div class="flex items-start justify-between gap-3">
							<a
								href={`/app/memories/${m.id}`}
								class="-m-1 min-w-0 flex-1 rounded-md p-1 transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
							>
								<p class="text-sm">{truncate(m.content, 300)}</p>
								<div class="mt-2 flex flex-wrap items-center gap-2">
									<Badge class={TYPE_BADGE[m.type as keyof typeof TYPE_BADGE] ?? ''}>{m.type}</Badge
									>
									{#if m.tags?.includes(ALWAYS_TAG)}
										<Badge>always</Badge>
									{/if}
									<span class="text-xs text-muted-foreground">{m.namespace}</span>
									<span class="text-xs text-muted-foreground">· {importancePct(m.importance)}%</span
									>
									<span class="text-xs text-muted-foreground">· {timeAgo(m.updatedAt)}</span>
									{#if m.archived}
										<Badge variant="outline">archived</Badge>
									{/if}
								</div>
								{#if m.tags?.length}
									<div class="mt-2 flex flex-wrap gap-1">
										{#each m.tags as tag (tag)}
											<span class="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
												{tag}
											</span>
										{/each}
									</div>
								{/if}
							</a>
							<div class="flex shrink-0 gap-1">
								<Button
									variant="ghost"
									size="icon"
									class="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
									onclick={() => void toggleRule(m)}
									aria-label={m.tags?.includes(ALWAYS_TAG)
										? 'Remove from briefing'
										: 'Elevate to rule'}
									title={m.tags?.includes(ALWAYS_TAG)
										? 'Remove from the briefing'
										: 'Elevate to a standing rule'}
								>
									<Star class={m.tags?.includes(ALWAYS_TAG) ? 'size-4 fill-current' : 'size-4'} />
								</Button>
								<Button
									variant="ghost"
									size="icon"
									class="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
									onclick={() => toggleArchive(m)}
									aria-label={m.archived ? 'Restore' : 'Archive'}
								>
									{#if m.archived}
										<ArchiveRestore class="size-4" />
									{:else}
										<Archive class="size-4" />
									{/if}
								</Button>
								<Button
									variant="ghost"
									size="icon"
									class="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
									onclick={() =>
										(pendingDelete = {
											title: 'Delete this memory?',
											description: `"${truncate(m.content, 80)}" will be permanently lost. This cannot be undone.`,
											run: () => del(String(m.id))
										})}
									aria-label="Delete"
								>
									<Trash2 class="size-4 text-destructive" />
								</Button>
							</div>
						</div>
					</CardContent>
				</Card>
			{/each}
			{#if hasMore}
				<div class="flex justify-center pt-2">
					<Button variant="outline" onclick={loadMore} disabled={loadingMore}>
						{#if loadingMore}<LoaderCircle class="size-4 animate-spin" />{/if}
						Load more
					</Button>
				</div>
			{/if}
		</div>
	{/if}

	<MemoryFormDialog bind:open={showCreate} namespaces={namespaceList} onSaved={load} />

	<ConfirmDeleteDialog
		open={pendingDelete !== null}
		onClose={() => (pendingDelete = null)}
		title={pendingDelete?.title ?? 'Delete this item?'}
		description={pendingDelete?.description ?? ''}
		onConfirm={pendingDelete?.run}
	/>
</div>
