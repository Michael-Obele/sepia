<script lang="ts">
	import { Plug, Server, Shield } from '@lucide/svelte';
	import ArchitectureFlow from '$lib/components/landing/architecture-flow.svelte';
</script>

<!-- Architecture -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="grid items-center gap-12 lg:grid-cols-2">
			<div>
				<h2
					class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
					style="letter-spacing: -0.03em"
				>
					Simple architecture.<br />Serious capability.
				</h2>
				<p class="mt-4 text-muted-foreground">
					One Bun process serves both the MCP endpoint and the REST API. The dashboard is
					server-rendered with remote functions — page loads never wake your VM. Postgres handles
					persistence.
				</p>
				<div class="mt-8 space-y-3">
					<div class="flex items-start gap-3">
						<Server class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Scale-to-zero</p>
							<p class="text-sm text-muted-foreground">
								The server only spins up for real API calls — browsing the dashboard never wakes it.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<Shield class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Two-phase auth</p>
							<p class="text-sm text-muted-foreground">
								Bearer tokens for local editors. OAuth 2.1 + PKCE for web AIs like ChatGPT and
								Gemini.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<Plug class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Works everywhere</p>
							<p class="text-sm text-muted-foreground">
								12 AI tools supported out of the box — local editors and web-based AIs alike.
							</p>
						</div>
					</div>
				</div>
			</div>

			<!-- Architecture flow -->
			<div class="m-4 rounded-xl border border-border/50 bg-card/40 p-2">
				<ArchitectureFlow />
			</div>
		</div>
	</div>
</section>
