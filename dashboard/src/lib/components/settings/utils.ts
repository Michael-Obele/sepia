/** Format an ISO timestamp for display. */
export const fmt = (v: string | null) => (v ? new Date(v).toLocaleString() : '—');

/** A share of a total, as a percentage. */
export function pct(n: number, of: number): string {
	if (!of) return '—';
	return `${Math.round((n / of) * 100)}%`;
}
