<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import { getConnectPage } from '$lib/remote/index.js';
	import { fresh } from '$lib/fresh.js';
	import ConnectHeader from '$lib/components/connect/connect-header.svelte';
	import ConnectProgress from '$lib/components/connect/connect-progress.svelte';
	import ConnectTargetPicker from '$lib/components/connect/connect-target-picker.svelte';
	import ClientSteps from '$lib/components/connect/client-steps.svelte';
	import MemoryInstructions from '$lib/components/connect/memory-instructions.svelte';
	import OAuthInstructions from '$lib/components/connect/oauth-instructions.svelte';
	import ConnectHowTo from '$lib/components/connect/connect-how-to.svelte';
	import ApiKeySection from '$lib/components/connect/api-key-section.svelte';
	import EditorConfigSection from '$lib/components/connect/editor-config-section.svelte';
	import OAuthConnectionsSection from '$lib/components/connect/oauth-connections-section.svelte';
	import AlwaysOnMemory from '$lib/components/connect/always-on-memory.svelte';
	import SupportedClients from '$lib/components/connect/supported-clients.svelte';
	import { MCP_URL, maskToken } from '$lib/components/connect/config.js';
	import { targets } from '$lib/components/connect/targets.js';
	import { IsMounted, PersistedState } from 'runed';
	import { toast } from 'svelte-sonner';

	let copied = $state('');

	async function copy(text: string, key: string) {
		await navigator.clipboard.writeText(text);
		copied = key;
		setTimeout(() => (copied = ''), 1500);
		// Every copy ticks a step (goal gradient), persisted so progress
		// survives a refresh.
		switch (key) {
			case 'url':
			case 'mcp-url':
				markStep(1);
				break;
			case 'quick':
			case 'full':
				markStep(3);
				break;
			default:
				// Config, key, installer, and per-editor copies all tick the
				// config step, and if an API key exists, the token step too.
				markStep(1);
				if (hasApiKey) markStep(2);
				break;
		}
	}

	// Auto-select whichever target is marked most popular.
	let selected = $state(targets.find((t) => t.popular)?.id ?? targets[0].id);
	const current = $derived(targets.find((t) => t.id === selected) ?? targets[0]);

	// Goal gradient: the stepper adapts to the auth path. OAuth AIs authorize,
	// Bearer editors paste a config and verify.
	const oauthSteps = ['Pick your AI', 'Copy the URL', 'Authorize', 'Add instructions'];
	const bearerSteps = ['Pick your AI', 'Copy the config', 'Add your token', 'Verify'];
	const steps = $derived(current.auth === 'OAuth' ? oauthSteps : bearerSteps);

	let { data } = $props();
	const isAuthed = () => Boolean(data.user);

	/** This page's view model: the API keys plus the OAuth connections. */
	type View = Awaited<ReturnType<typeof getConnectPage>>;

	// AWAITED DURING SSR: ONE Neon HTTP round trip carries BOTH credential
	// planes (keys + clients + tokens), serialised into the payload, so the
	// browser makes no initial data request.
	const initialPage: View = isAuthed() ? await getConnectPage() : { apiKeys: [], connections: [] };

	let view = $state<View>(initialPage);
	let apiKeys = $derived(view.apiKeys);
	let connections = $derived(view.connections);

	/** Re-read both credential planes in one round trip. */
	async function reload() {
		apiKeysLoaded = false;
		connectionsLoaded = false;
		try {
			view = await fresh(getConnectPage());
		} finally {
			apiKeysLoaded = true;
			connectionsLoaded = true;
		}
	}

	// The credential for Bearer configs is ALWAYS the API key, never the
	// rotating session token. The plaintext is only known right after
	// create/regenerate, so a reload shows a placeholder instead.
	let newKey = $state<string | null>(null);
	const hasApiKey = $derived(apiKeys.length > 0);
	const bearerCredential = $derived(newKey ?? 'YOUR_API_KEY');
	const maskedCredential = $derived(maskToken(bearerCredential));

	let apiKeysLoaded = $state(true);
	let connectionsLoaded = $state(true);

	// ── Connect progress (Goal Gradient + IKEA Effect) ──────────────────
	// 4 steps: 0 Pick AI (pre-completed), 1 Copy URL/config, 2 Authorize/token, 3 Instructions/verify.
	// Persisted per-auth-path via PersistedState so refresh doesn't reset momentum.
	type ProgressState = { oauth: boolean[]; bearer: boolean[] };
	const STARTER_STEPS = [true, false, false, false];
	function defaultProgress(): ProgressState {
		return { oauth: [...STARTER_STEPS], bearer: [...STARTER_STEPS] };
	}
	/** Validate a stored step array, defending against stale or corrupt data. */
	function isStepArray(value: unknown): value is boolean[] {
		return Array.isArray(value) && value.length === 4 && value.every((v) => typeof v === 'boolean');
	}
	function coerceProgress(value: unknown): ProgressState {
		const d = defaultProgress();
		if (!value || typeof value !== 'object') return d;
		const parsed = value as Partial<ProgressState>;
		return {
			oauth: isStepArray(parsed.oauth) ? parsed.oauth : d.oauth,
			bearer: isStepArray(parsed.bearer) ? parsed.bearer : d.bearer
		};
	}
	// PersistedState persists plain objects/arrays deeply, so mutating
	// progress.current.oauth[i] writes to storage automatically (and syncs
	// across tabs). The validating serializer replaces the manual JSON round-trip.
	const progress = new PersistedState<ProgressState>('sepia:connect-progress', defaultProgress(), {
		serializer: {
			serialize: JSON.stringify,
			deserialize: (raw: string) => {
				try {
					return coerceProgress(JSON.parse(raw));
				} catch {
					return defaultProgress();
				}
			}
		}
	});
	// Storage is unavailable during SSR, so render defaults until mounted,
	// otherwise hydration would mismatch for returning visitors with progress.
	const isMounted = new IsMounted();
	function markStep(idx: number) {
		const key = current.auth === 'OAuth' ? 'oauth' : 'bearer';
		if (!progress.current[key][idx]) {
			progress.current[key][idx] = true;
			if (idx === 1 || idx === 3) toast.success(steps[idx]);
		} else {
			// Only steps 1 and 2 toggle off: step 0 is the smart default and
			// step 3 is final verification, so both stay sticky.
			if (idx === 1 || idx === 2) progress.current[key][idx] = false;
		}
	}
	function resetProgress() {
		progress.current = defaultProgress();
		toast('Progress reset');
	}
	const curProgress = $derived(
		isMounted.current
			? progress.current[current.auth === 'OAuth' ? 'oauth' : 'bearer']
			: STARTER_STEPS
	);
	const completedCount = $derived(curProgress.filter(Boolean).length);
	const allDone = $derived(completedCount === steps.length);
	// Celebrate completion once per mount.
	let celebrated = $state(false);
	$effect(() => {
		if (allDone && !celebrated) {
			celebrated = true;
			toast.success('All steps done — restart your AI and ask “what do you know about me?”');
		}
		if (!allDone) celebrated = false;
	});
</script>

<svelte:head><title>Sepia — Connect an AI</title></svelte:head>

<div class="space-y-6">
	<ConnectHeader mcpUrl={MCP_URL} />

	<ConnectProgress
		{steps}
		{curProgress}
		{allDone}
		clientName={current.name}
		auth={current.auth}
		onMarkStep={markStep}
		onReset={resetProgress}
	/>

	<ConnectTargetPicker {targets} bind:selected />

	<ClientSteps
		target={current}
		done={curProgress}
		{copied}
		onCopy={copy}
		{hasApiKey}
		credential={bearerCredential}
		{maskedCredential}
		onMarkStep={markStep}
	/>

	{#if current.auth === 'OAuth'}
		<OAuthInstructions
			name={current.name}
			instructionsLocation={current.instructionsLocation}
			done={curProgress[3]}
			{copied}
			onCopy={copy}
		/>
	{:else}
		<MemoryInstructions
			name={current.name}
			tokenDone={curProgress[2]}
			verifyDone={curProgress[3]}
			{hasApiKey}
			onMarkStep={markStep}
		/>
	{/if}

	<ConnectHowTo mcpUrl={MCP_URL} {copied} onCopy={copy} />

	<ApiKeySection
		{apiKeys}
		loaded={apiKeysLoaded}
		{newKey}
		{copied}
		onCopy={copy}
		onReload={reload}
		onKeyRotated={(key) => (newKey = key)}
	>
		<EditorConfigSection
			credential={bearerCredential}
			{maskedCredential}
			{copied}
			onCopy={copy}
			enabled={hasApiKey}
		/>
	</ApiKeySection>

	<OAuthConnectionsSection {connections} loaded={connectionsLoaded} />

	<AlwaysOnMemory mcpUrl={MCP_URL} />

	<SupportedClients {targets} />

	<Card>
		<CardContent class="flex items-start gap-3 p-4">
			<ExternalLink class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
			<p class="text-sm text-muted-foreground">
				Web AIs (ChatGPT, Grok, Perplexity, Le Chat) use OAuth 2.1 — paste the URL and sign in with
				your dashboard password. Local editors (Claude Code, Cursor, Zed) use the Bearer token.
			</p>
		</CardContent>
	</Card>
</div>
