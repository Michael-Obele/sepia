<script lang="ts">
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import type { Target } from './types.js';

	let { targets }: { targets: Target[] } = $props();
</script>

<Card>
	<CardHeader>
		<CardTitle class="text-base">All supported clients</CardTitle>
		<CardDescription>Web platforms use OAuth; local editors use the Bearer token.</CardDescription>
	</CardHeader>
	<CardContent>
		<div class="overflow-x-auto overscroll-contain">
			<table class="w-full text-sm">
				<thead>
					<tr class="border-b text-left text-xs text-muted-foreground">
						<th class="pr-4 pb-2 font-medium">Client</th>
						<th class="pr-4 pb-2 font-medium">Auth</th>
						<th class="pb-2 font-medium">Steps</th>
					</tr>
				</thead>
				<tbody>
					{#each targets as t (t.id)}
						<tr class="border-b last:border-0">
							<td class="py-3 pr-4 font-medium">{t.name}</td>
							<td class="py-3 pr-4">
								<Badge variant={t.auth === 'OAuth' ? 'secondary' : 'outline'}>{t.auth}</Badge>
							</td>
							<td class="py-3">
								<ol class="list-inside list-decimal space-y-0.5 text-xs text-muted-foreground">
									{#each t.steps as s (s)}
										<li>{s}</li>
									{/each}
								</ol>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</CardContent>
</Card>
