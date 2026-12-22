<script lang="ts">
	import { Upload } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { toast } from 'svelte-sonner';
	import { importAll } from '$lib/remote/index.js';
	import SectionCard from './section-card.svelte';

	type ImportSummary = NonNullable<typeof importAll.result>;
	type ImportMode = 'skip' | 'replace' | 'fail';

	let documentText = $state('');
	let mode = $state<ImportMode>('skip');
	let summary = $state<ImportSummary | null>(null);
	let errorMessage = $state('');

	const documentIssues = $derived(importAll.fields.document.issues() ?? []);

	const summaryRows = $derived(
		summary
			? [
					[
						'Namespaces',
						`${summary.namespaces.created} created, ${summary.namespaces.existing} existing`
					],
					[
						'Entities',
						`${summary.entities.inserted} inserted, ${summary.entities.replaced} replaced, ${summary.entities.skipped} skipped`
					],
					[
						'Memories',
						`${summary.memories.inserted} inserted, ${summary.memories.replaced} replaced, ${summary.memories.skipped} skipped`
					],
					[
						'Relations',
						`${summary.relations.inserted} inserted, ${summary.relations.replaced} replaced, ${summary.relations.skipped} skipped`
					],
					['Links', `${summary.links.inserted} inserted`],
					['Remapped ids', String(summary.remapped)]
				]
			: []
	);

	async function readFile(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		try {
			documentText = await file.text();
			errorMessage = '';
		} catch {
			toast.error('Could not read that file');
		}
	}
</script>

<SectionCard
	description="Restore a JSON export into this account. Rows are matched by id or name, and namespaces by name."
	contentClass="space-y-4"
>
	{#snippet title()}<Upload class="size-4" /> Import data{/snippet}

	<form
		{...importAll.enhance(async (f) => {
			errorMessage = '';
			summary = null;
			try {
				if (await f.submit()) {
					summary = f.result ?? null;
					toast.success('Import finished');
				} else {
					errorMessage = f.fields.allIssues()?.[0]?.message ?? 'Check the form fields';
				}
			} catch (e) {
				errorMessage = (e as Error)?.message ?? 'Import failed';
				toast.error(errorMessage);
			}
		})}
		class="space-y-4"
	>
		<div class="space-y-2">
			<Label for="import-file">Choose a JSON export</Label>
			<Input
				id="import-file"
				type="file"
				accept=".json,application/json"
				onchange={readFile}
				class="min-h-11 md:min-h-9"
			/>
			<p class="text-xs text-muted-foreground">
				The file is read in your browser and fills the box below. Nothing is sent until you press
				Import.
			</p>
		</div>

		<div class="space-y-2">
			<Label for="import-document">JSON export</Label>
			<Textarea
				id="import-document"
				name="document"
				bind:value={documentText}
				rows={6}
				placeholder="Paste the JSON export here, or choose its file above."
				aria-invalid={documentIssues.length > 0}
				aria-describedby={documentIssues.length > 0
					? 'import-document-error'
					: 'import-document-hint'}
			/>
			{#if documentIssues.length > 0}
				<p class="text-sm text-destructive" id="import-document-error" role="alert">
					{documentIssues.map((issue) => issue.message).join(' ')}
				</p>
			{:else}
				<p class="text-xs text-muted-foreground" id="import-document-hint">
					Paste an export or choose its file above.
				</p>
			{/if}
		</div>

		<div class="space-y-2">
			<Label for="import-mode">When an item already exists</Label>
			<select
				id="import-mode"
				name="mode"
				bind:value={mode}
				class="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm md:min-h-9"
			>
				<option value="skip">Skip it, keep what is there</option>
				<option value="replace">Replace it with the imported version</option>
				<option value="fail">Stop at the first conflict</option>
			</select>
			<p class="text-xs text-muted-foreground">
				Skip keeps existing ids and adds only what is missing. Replace overwrites matching rows.
				Fail stops at the first conflict, and rows already imported stay because there is no
				rollback.
			</p>
		</div>

		<Button
			type="submit"
			variant="outline"
			disabled={importAll.pending > 0}
			class="min-h-11 gap-1 md:min-h-9"
		>
			<Upload class="size-4" />
			{importAll.pending > 0 ? 'Importing…' : 'Import data'}
		</Button>

		{#if errorMessage}
			<p class="text-sm text-destructive" role="alert">{errorMessage}</p>
		{/if}

		{#if summary}
			<div class="rounded-md border p-3">
				<p class="text-sm font-medium">Import complete</p>
				<dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
					{#each summaryRows as [label, value] (label)}
						<dt class="text-muted-foreground">{label}</dt>
						<dd class="tabular-nums">{value}</dd>
					{/each}
				</dl>
			</div>
		{/if}
	</form>
</SectionCard>
