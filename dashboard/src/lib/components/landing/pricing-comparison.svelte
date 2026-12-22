<script lang="ts">
	import { Check, Minus, Info } from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as Tooltip from '$lib/components/ui/tooltip/index.js';

	type Row = { label: string; free: boolean | string; pro: boolean | string; info?: string };
	type Group = { group: string; rows: Row[] };

	const comparison: Group[] = [
		{
			group: 'Core',
			rows: [
				{ label: 'Knowledge graph (entities, relations, memories)', free: true, pro: true },
				{ label: 'Unified search + graph traversal', free: true, pro: true },
				{ label: 'Auto-maintenance — dedupe, decay, purge', free: true, pro: true },
				{ label: 'Conversation ingest — resume on any AI', free: true, pro: true },
				{ label: 'MCP + OAuth 2.1 for web AIs', free: true, pro: true },
				{ label: 'Export everything, JSON', free: true, pro: true }
			]
		},
		{
			group: 'Scale',
			rows: [
				{ label: 'Namespaces', free: '1', pro: '100' },
				{ label: 'Memories', free: '1,000', pro: '1,000,000' },
				{
					label: 'Web AI connections',
					free: '2',
					pro: 'Unlimited',
					info: 'Web AI = ChatGPT, Claude web, Grok, Gemini, Perplexity, Le Chat connected via OAuth. Local apps that redirect back to your own machine (LM Studio, Cursor) and editors that use an API key never count toward this limit.'
				}
			]
		},
		{
			group: 'Support & trust',
			rows: [
				{ label: 'Hosted, zero-ops (backups, uptime)', free: true, pro: true },
				{ label: 'Priority support', free: false, pro: true },
				{ label: 'Beta pricing locked for life of subscription', free: false, pro: true },
				{ label: 'Early access to new features', free: false, pro: true }
			]
		}
	];
</script>

<section class="relative px-4 py-16 sm:py-20">
	<div class="mx-auto max-w-5xl">
		<div class="text-center">
			<Badge variant="outline" class="mb-4 font-mono text-xs tracking-wider uppercase"
				>Free vs Pro</Badge
			>
			<h2 class="text-3xl font-semibold tracking-tight sm:text-4xl" style="letter-spacing: -0.03em">
				The difference is scale, not access.
			</h2>
			<p class="mt-4 text-muted-foreground">
				Both plans are the same product with the same rights. Pro simply removes the ceilings.
			</p>
		</div>

		<Tooltip.Provider>
			<div class="mt-12 overflow-x-auto rounded-2xl border border-border/60 bg-card/30">
				<table class="w-full min-w-140 text-sm">
					<thead>
						<tr class="border-b border-border/60">
							<th class="p-4 text-left font-medium text-muted-foreground">Feature</th>
							<th class="w-28 p-4 text-center font-semibold">Free</th>
							<th class="w-28 p-4 text-center font-semibold text-brand">Pro</th>
						</tr>
					</thead>
					<tbody>
						{#each comparison as group (group.group)}
							<tr class="border-b border-border/40 bg-muted/20">
								<td
									colspan="3"
									class="px-4 py-2 font-mono text-xs tracking-wider text-muted-foreground uppercase"
								>
									{group.group}
								</td>
							</tr>
							{#each group.rows as row (row.label)}
								<tr class="border-b border-border/30 last:border-b-0">
									<td class="p-4 text-foreground/90">
										<span class="inline-flex items-center gap-1.5">
											{row.label}
											{#if row.info}
												<Tooltip.Root>
													<Tooltip.Trigger
														class="inline-flex size-5 items-center justify-center rounded-full border border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted"
														aria-label="More info about {row.label}"
													>
														<Info class="size-3" aria-hidden="true" />
													</Tooltip.Trigger>
													<Tooltip.Content side="top" class="max-w-72 text-xs leading-relaxed">
														{row.info}
													</Tooltip.Content>
												</Tooltip.Root>
											{/if}
										</span>
									</td>
									<td class="p-4 text-center">
										{#if row.free === true}
											<Check class="mx-auto size-4 text-brand" aria-hidden="true" />
											<span class="sr-only">Included</span>
										{:else if row.free === false}
											<Minus class="mx-auto size-4 text-muted-foreground" aria-hidden="true" />
											<span class="sr-only">Not included</span>
										{:else}
											<span class="font-mono text-xs text-muted-foreground tabular-nums"
												>{row.free}</span
											>
										{/if}
									</td>
									<td class="p-4 text-center">
										{#if row.pro === true}
											<Check class="mx-auto size-4 text-brand" aria-hidden="true" />
											<span class="sr-only">Included</span>
										{:else if row.pro === false}
											<Minus class="mx-auto size-4 text-muted-foreground" aria-hidden="true" />
											<span class="sr-only">Not included</span>
										{:else}
											<span class="font-mono text-xs font-medium text-foreground tabular-nums"
												>{row.pro}</span
											>
										{/if}
									</td>
								</tr>
							{/each}
						{/each}
					</tbody>
				</table>
			</div>
		</Tooltip.Provider>
		<p class="mt-3 text-center text-xs text-muted-foreground">
			Fair-use applies to the 1,000,000-memory ceiling. Reads, search, and export are never limited.
			AI editors are unlimited on every plan.
		</p>
	</div>
</section>
