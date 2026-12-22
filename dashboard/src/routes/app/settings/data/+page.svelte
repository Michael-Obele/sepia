<script lang="ts">
	import { getDataPage } from '$lib/remote/index.js';
	import { fresh } from '$lib/fresh.js';
	import ExportSection from '$lib/components/settings/export-section.svelte';
	import ImportSection from '$lib/components/settings/import-section.svelte';
	import PruneSection from '$lib/components/settings/prune-section.svelte';
	import TelemetryRowsSection from '$lib/components/settings/telemetry-rows-section.svelte';
	import TelemetryReportSection from '$lib/components/settings/telemetry-report-section.svelte';
	import SearchFailuresSection from '$lib/components/settings/search-failures-section.svelte';
	import EraseTelemetrySection from '$lib/components/settings/erase-telemetry-section.svelte';

	let { data } = $props();
	const isAuthed = () => Boolean(data.user);

	/** This page's view model: stats, raw rows, the failure queue and the report. */
	type DataPage = Awaited<ReturnType<typeof getDataPage>>;

	// AWAITED DURING SSR: the stats, the raw rows and the failure queue come
	// back in ONE Neon HTTP round trip, serialised into the payload, so the
	// browser makes no initial data request. This replaced FOUR remote calls.
	const initialPage = isAuthed() ? await getDataPage() : null;

	let view = $state<DataPage | null>(initialPage);

	// Render `view` DIRECTLY: wrapping it in a promise for `{#await}` would
	// leave each card stuck on its skeleton.
	/** Re-read the page after a mutation. */
	async function reload() {
		view = await fresh(getDataPage());
	}
</script>

<div class="space-y-6">
	<ExportSection />

	<ImportSection />

	<!-- The destructive bulk sweep, next to the number it would act on. -->
	<PruneSection stats={view?.stats} onReload={reload} />

	<TelemetryRowsSection events={view?.events} />

	<TelemetryReportSection report={view?.report} />

	<SearchFailuresSection failures={view?.failures} />

	<EraseTelemetrySection onReload={reload} />
</div>
