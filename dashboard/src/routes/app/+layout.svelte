<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import AppSidebar from '$lib/components/app-sidebar.svelte';
	import SignIn from '$lib/components/sign-in.svelte';
	import { onMount } from 'svelte';
	import { refreshSession } from '$lib/remote/index.js';

	let { data, children } = $props();
	const isAuthed = () => Boolean(data.user);

	// Sliding sessions: the server pushes expiry forward, this renews the
	// browser cookie's maxAge. Fire-and-forget; never runs during SSR.
	onMount(() => {
		if (data.user) void refreshSession().catch(() => {});
	});
</script>

<svelte:head>
	<title>Sepia — Memory Server</title>
	<meta name="description" content="Browse, search, and manage your AI memory knowledge graph." />
</svelte:head>

{#if isAuthed()}
	<a
		href="#main-content"
		class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
	>
		Skip to content
	</a>
	<Sidebar.Provider class="overflow-x-hidden">
		<AppSidebar user={data.user} />
		<main
			id="main-content"
			tabindex="-1"
			class="flex min-h-svh min-w-0 flex-1 flex-col overflow-x-hidden focus:outline-none"
		>
			<Sidebar.Trigger class="mt-2 ml-2 shrink-0" />
			<div class="min-w-0 flex-1 overflow-hidden p-4 md:p-6 lg:p-8">
				{@render children()}
			</div>
		</main>
	</Sidebar.Provider>
{:else}
	<SignIn />
{/if}
