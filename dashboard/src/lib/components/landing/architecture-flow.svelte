<script lang="ts">
	import { Chart, Group, Link, Rect, Layer, Text, Tooltip } from 'layerchart';
	import { Sankey } from 'layerchart/graph';

	// The Sepia architecture as a flow: 12 AI tools + the dashboard funnel
	// through one Bun process into Postgres.
	const data = {
		nodes: [
			{ id: 'Local editors', type: 'client' },
			{ id: 'Web AIs', type: 'client' },
			{ id: 'Dashboard', type: 'client' },
			{ id: 'MCP', type: 'endpoint' },
			{ id: 'REST', type: 'endpoint' },
			{ id: 'Bun', type: 'server' },
			{ id: 'Postgres', type: 'db' }
		],
		links: [
			{ source: 'Local editors', target: 'MCP', value: 6 },
			{ source: 'Web AIs', target: 'MCP', value: 6 },
			{ source: 'Dashboard', target: 'REST', value: 1 },
			{ source: 'MCP', target: 'Bun', value: 12 },
			{ source: 'REST', target: 'Bun', value: 1 },
			{ source: 'Bun', target: 'Postgres', value: 13 }
		]
	};

	// One hue per role feeds both the node blocks and their flows.
	const roleColors: Record<string, string> = {
		client: 'var(--chart-2)',
		endpoint: 'var(--brand)',
		server: 'var(--chart-3)',
		db: 'var(--chart-4)'
	};

	const roleLabels: Record<string, string> = {
		client: 'Client',
		endpoint: 'Endpoint',
		server: 'Server',
		db: 'Database'
	};

	function nodeColor(node: { type: string }): string {
		return roleColors[node.type] ?? 'var(--muted-foreground)';
	}

	function linkColor(link: { source: { type: string } }): string {
		return roleColors[link.source.type] ?? 'var(--muted-foreground)';
	}
</script>

<Chart {data} flatData={[]} height={420}>
	{#snippet children({ context })}
		<Layer>
			<Sankey nodeId={(d) => d.id} nodeWidth={10} nodePadding={18}>
				{#snippet children({ links, nodes })}
					{@const minX0 = Math.min(...nodes.map((n) => n.x0 ?? 0))}
					{#each links as link ([link.value, link.source.id, link.target.id].join('-'))}
						<Link
							sankey
							data={link}
							strokeWidth={link.width}
							stroke={linkColor(link)}
							class="opacity-80"
							onpointermove={(e) => context.tooltip.show(e, { link })}
							onpointerleave={() => context.tooltip.hide()}
						/>
					{/each}

					{#each nodes as node (node.id)}
						{@const nodeWidth = (node.x1 ?? 0) - (node.x0 ?? 0)}
						{@const nodeHeight = (node.y1 ?? 0) - (node.y0 ?? 0)}
						{@const isLeftColumn = (node.x0 ?? 0) <= minX0 + 1}
						<Group x={node.x0} y={node.y0}>
							<Rect
								width={nodeWidth}
								height={nodeHeight}
								fill={nodeColor(node)}
								class="transition-opacity hover:opacity-80"
								onpointermove={(e) => context.tooltip.show(e, { node })}
								onpointerleave={() => context.tooltip.hide()}
							/>
							<Text
								value={node.id}
								x={isLeftColumn ? -6 : nodeWidth + 6}
								y={nodeHeight / 2}
								textAnchor={isLeftColumn ? 'end' : 'start'}
								verticalAnchor="middle"
								class="pointer-events-none fill-foreground/90 text-xs font-medium"
							/>
						</Group>
					{/each}
				{/snippet}
			</Sankey>
		</Layer>

		<Tooltip.Root>
			{#snippet children({ data: tip })}
				{#if tip?.link}
					<Tooltip.Header>{tip.link.source.id} → {tip.link.target.id}</Tooltip.Header>
					<Tooltip.List>
						<Tooltip.Item label="Flow" value={tip.link.value} format="integer" />
					</Tooltip.List>
				{:else if tip?.node}
					<Tooltip.Header>{tip.node.id}</Tooltip.Header>
					<Tooltip.List>
						<Tooltip.Item label="Role" value={roleLabels[tip.node.type] ?? tip.node.type} />
					</Tooltip.List>
				{/if}
			{/snippet}
		</Tooltip.Root>
	{/snippet}
</Chart>
