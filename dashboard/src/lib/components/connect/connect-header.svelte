<script lang="ts">
	let { mcpUrl }: { mcpUrl: string } = $props();
</script>

<div>
	<h1 class="text-2xl font-semibold tracking-tight">Connect an AI</h1>
	<p class="text-sm text-muted-foreground">
		Point any MCP-capable AI at your memory server. The server URL is <code
			class="rounded bg-muted px-1">{mcpUrl}</code
		>.
	</p>
</div>
