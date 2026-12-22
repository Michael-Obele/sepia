<script lang="ts">
	import { Search, LoaderCircle, ChevronDown, Check } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { cls } from '@layerstack/tailwind';

	type RootResult = { id: string | number; name: string; type: string };

	let {
		mode = $bindable(),
		rootSearch = $bindable(),
		rootResults,
		depth = $bindable(),
		typeFilter,
		sticky,
		allTypes,
		loading,
		onSearchRoots,
		onPickRoot,
		onLoadGraph,
		onToggleType,
		onClearTypes,
		onStickyChange
	}: {
		mode: 'full' | 'focus';
		rootSearch: string;
		rootResults: RootResult[];
		depth: number;
		typeFilter: Set<string>;
		sticky: boolean;
		allTypes: string[];
		loading: boolean;
		onSearchRoots: () => void;
		onPickRoot: (id: string, name: string) => void;
		onLoadGraph: () => void;
		onToggleType: (type: string) => void;
		onClearTypes: () => void;
		onStickyChange: (checked: boolean | 'indeterminate') => void;
	} = $props();
</script>

<Card>
	<CardContent class="flex flex-wrap items-end gap-3 p-4">
		<div class="space-y-1">
			<span class="text-xs text-muted-foreground">View</span>
			<div class="flex overflow-hidden rounded-md border">
				<button
					type="button"
					onclick={() => (mode = 'full')}
					class={cls(
						'px-3 py-1.5 text-sm transition-colors',
						mode === 'full'
							? 'bg-primary text-primary-foreground'
							: 'bg-background text-muted-foreground hover:bg-accent'
					)}
				>
					Full graph
				</button>
				<button
					type="button"
					onclick={() => (mode = 'focus')}
					class={cls(
						'px-3 py-1.5 text-sm transition-colors',
						mode === 'focus'
							? 'bg-primary text-primary-foreground'
							: 'bg-background text-muted-foreground hover:bg-accent'
					)}
				>
					Focus
				</button>
			</div>
		</div>

		{#if mode === 'focus'}
			<div class="space-y-1">
				<label for="root-search" class="text-xs text-muted-foreground">Root entity</label>
				<div class="relative">
					<Search class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						id="root-search"
						bind:value={rootSearch}
						placeholder="Search root entity…"
						class="w-56 pl-9"
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								onSearchRoots();
							}
						}}
					/>
				</div>
				{#if rootResults.length > 0}
					<div
						class="absolute z-10 mt-1 max-h-40 w-56 space-y-1 overflow-y-auto overscroll-contain rounded-md border bg-background p-1 shadow-md"
					>
						{#each rootResults as r (r.id)}
							<button
								type="button"
								onclick={() => onPickRoot(String(r.id), r.name)}
								class="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
							>
								<span class="truncate">{r.name}</span>
								<Badge variant="outline">{r.type}</Badge>
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<div class="space-y-1">
				<label for="depth-slider" class="text-xs text-muted-foreground">Depth: {depth}</label>
				<input
					id="depth-slider"
					type="range"
					bind:value={depth}
					min={1}
					max={3}
					step={1}
					class="w-32"
					onchange={onLoadGraph}
					aria-label="Traversal depth"
				/>
			</div>
			<Button onclick={onLoadGraph} disabled={loading}>
				{#if loading}<LoaderCircle class="size-4 animate-spin" />{/if}
				Traverse
			</Button>
		{/if}

		{#if mode === 'full' && allTypes.length > 0}
			<div class="space-y-1">
				<span class="text-xs text-muted-foreground">Filter by entity type</span>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						<Button variant="outline" class="gap-2">
							{typeFilter.size === 0
								? 'All types'
								: typeFilter.size === 1
									? '1 type'
									: `${typeFilter.size} types`}
							<ChevronDown class="size-4" />
						</Button>
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						align="start"
						class="max-h-80 w-auto max-w-[min(92vw,22rem)] min-w-(--bits-dropdown-menu-anchor-width)"
					>
						<DropdownMenu.Item onclick={onClearTypes} class="whitespace-nowrap">
							{#if typeFilter.size === 0}
								<Check class="size-4 shrink-0" />
							{:else}
								<span class="size-4 shrink-0"></span>
							{/if}
							<span class="truncate">All types</span>
						</DropdownMenu.Item>
						<DropdownMenu.Separator />
						{#each allTypes as type (type)}
							<DropdownMenu.Item onclick={() => onToggleType(type)} class="whitespace-nowrap">
								{#if typeFilter.has(type)}
									<Check class="size-4 shrink-0" />
								{:else}
									<span class="size-4 shrink-0"></span>
								{/if}
								<span class="min-w-0 flex-1 truncate" title={type}>{type}</span>
							</DropdownMenu.Item>
						{/each}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		{/if}

		<Label for="sticky-nodes" class="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
			<Checkbox id="sticky-nodes" checked={sticky} onCheckedChange={onStickyChange} />
			Sticky nodes
		</Label>
	</CardContent>
</Card>
