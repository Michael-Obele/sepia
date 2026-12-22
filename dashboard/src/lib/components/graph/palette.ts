// The graph palette is the theme's chart ramp, so it follows light/dark
// instead of being five hardcoded hues.
export const CHART_COLORS = [
	'var(--chart-1)',
	'var(--chart-2)',
	'var(--chart-3)',
	'var(--chart-4)',
	'var(--chart-5)'
];

const typeColors: Record<string, string> = {
	person: 'var(--chart-1)',
	project: 'var(--chart-2)',
	tool: 'var(--chart-3)',
	concept: 'var(--chart-4)',
	repo: 'var(--chart-5)'
};

export function typeColor(type: string, index: number): string {
	return typeColors[type] ?? CHART_COLORS[index % CHART_COLORS.length];
}

/** Deterministic colour per type, so the legend and the nodes always agree. */
export function buildTypeColorMap(types: string[]): Map<string, string> {
	const map = new Map<string, string>();
	types.forEach((type, index) => map.set(type, typeColor(type, index)));
	return map;
}

export function nodeRadius(n: { importance?: number }): number {
	return 10 + (n.importance ?? 0.5) * 16;
}
