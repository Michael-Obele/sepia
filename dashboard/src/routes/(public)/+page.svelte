<script lang="ts">
	import HeroSection from '$lib/components/landing/hero-section.svelte';
	import ToolsSection from '$lib/components/landing/tools-section.svelte';
	import InstallSection from '$lib/components/landing/install-section.svelte';
	import LandingFeatures from '$lib/components/landing/features.svelte';
	import ConversationSection from '$lib/components/landing/conversation-section.svelte';
	import MemoryGrowthSection from '$lib/components/landing/memory-growth-section.svelte';
	import RecallSection from '$lib/components/landing/recall-section.svelte';
	import ArchitectureSection from '$lib/components/landing/architecture-section.svelte';
	import CtaSection from '$lib/components/landing/cta-section.svelte';

	let { data } = $props();

	const authed = $derived(Boolean(data.user));
</script>

<svelte:head>
	<title>Sepia — Memory Server for AI Agents</title>
	<meta
		name="description"
		content="A self-hosted, remote knowledge-graph memory server for AI agents. Connect Grok, ChatGPT, and your editor in 60 seconds. Conversation ingest — switch AIs mid-task, resume with a distilled digest. 7 MCP tools, free to self-host, your data stays yours."
	/>
</svelte:head>

<HeroSection {authed} />
<ToolsSection />
<InstallSection />
<LandingFeatures />
<ConversationSection />
<MemoryGrowthSection />
<RecallSection />
<ArchitectureSection />
<CtaSection />
