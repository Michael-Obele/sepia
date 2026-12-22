<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { toast } from 'svelte-sonner';
	import { eraseTelemetry } from '$lib/remote/index.js';
	import ConfirmDeleteDialog from '$lib/components/confirm-delete-dialog.svelte';
	import SectionCard from './section-card.svelte';

	let { onReload }: { onReload: () => Promise<void> } = $props();

	let erasing = $state(false);
	let confirmErase = $state(false);

	async function runErase() {
		confirmErase = false;
		erasing = true;
		try {
			// The form's default behaviour, invalidating every query on success,
			// replaces the manual report/events refreshes this used to do.
			const ok = await eraseTelemetry.submit();
			if (ok) {
				const deleted = eraseTelemetry.result ?? 0;
				toast.success(`Erased ${deleted} telemetry ${deleted === 1 ? 'row' : 'rows'}`, {
					description:
						'The setting is unchanged. Turn telemetry off on Preferences if you want it to stop collecting.'
				});
				await onReload();
			}
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Could not erase telemetry');
		} finally {
			erasing = false;
		}
	}
</script>

<!-- Erase is separate from "off" on purpose: stopping collection is not the
     same as removing what was already collected. -->
<SectionCard
	description="Deleting is also how you enforce the retention promise early, with no waiting for the configured window."
	contentClass="flex flex-wrap items-center justify-between gap-3"
>
	{#snippet title()}<Trash2 class="size-4" /> Erase telemetry{/snippet}
	<p class="max-w-prose text-xs text-muted-foreground">
		Removes every telemetry row for this account. It does not change the setting, so if telemetry is
		still on it will simply start recording again.
	</p>
	<!-- The form wraps the trigger; confirming in the dialog submits it. -->
	<form {...eraseTelemetry} class="contents">
		<Button
			variant="outline"
			disabled={erasing}
			onclick={() => (confirmErase = true)}
			class="min-h-11 md:min-h-9"
		>
			{erasing ? 'Erasing…' : 'Erase all telemetry'}
		</Button>
	</form>
</SectionCard>

<ConfirmDeleteDialog
	open={confirmErase}
	onClose={() => (confirmErase = false)}
	title="Erase all telemetry?"
	description="This permanently removes every telemetry row stored for your account. The telemetry setting itself is left as it is. This cannot be undone."
	confirmLabel="Erase all telemetry"
	onConfirm={runErase}
/>
