<script lang="ts">
	import { BarChart, defaultChartPadding } from 'layerchart';

	// Honest operation counts per MCP tool, straight from src/tools/*.ts.
	// manage_memory has 8 actions (briefing + ingest among them); traverse moved
	// from its own tool into manage_relation in 1.15.0; wake was added.
	const data = [
		{ tool: 'manage_memory', ops: 8 },
		{ tool: 'manage_entity', ops: 6 },
		{ tool: 'manage_namespace', ops: 4 },
		{ tool: 'manage_relation', ops: 4 },
		{ tool: 'prune_memories', ops: 1 },
		{ tool: 'search', ops: 1 },
		{ tool: 'wake', ops: 1 }
	];
</script>

<BarChart
	{data}
	x="ops"
	y="tool"
	orientation="horizontal"
	series={[{ key: 'ops', value: 'ops', color: 'var(--color-brand)' }]}
	axis="y"
	rule={false}
	props={{
		yAxis: {
			tickLabelProps: {
				textAnchor: 'start',
				dx: 6,
				dy: 2,
				class: 'text-xs fill-foreground stroke-none'
			},
			tickLength: 0
		},
		xAxis: {
			ticks: [0, 2, 4, 6],
			format: (d) => ''
		}
	}}
	padding={defaultChartPadding({ left: 0, bottom: 16 })}
	height={300}
/>
