import type { MemoryType } from '@sepia/shared';

/** Format an ISO timestamp for display. */
export function formatDate(iso: string | null | undefined): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	return d.toLocaleString(undefined, {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
}

/** Relative time like "3h ago" / "2d ago". */
export function timeAgo(iso: string | null | undefined): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
	if (seconds < 60) return 'just now';
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days}d ago`;
	const months = Math.floor(days / 30);
	if (months < 12) return `${months}mo ago`;
	return `${Math.floor(months / 12)}y ago`;
}

/** Importance as a 0-100 percentage for display. */
export function importancePct(importance: number | null | undefined): number {
	return Math.round((importance ?? 0.5) * 100);
}

/** Tailwind badge classes per memory type (semantic tokens only). */
export const TYPE_BADGE: Record<MemoryType, string> = {
	fact: 'bg-info/15 text-info',
	observation: 'bg-primary/15 text-primary',
	preference: 'bg-warning/15 text-warning',
	instruction: 'bg-success/15 text-success'
};

/** Tailwind badge classes per entity type (fallback for unknown types). */
export function entityTypeBadge(type: string): string {
	const map: Record<string, string> = {
		person: 'bg-primary/15 text-primary',
		project: 'bg-info/15 text-info',
		tool: 'bg-success/15 text-success',
		concept: 'bg-warning/15 text-warning',
		repo: 'bg-muted text-muted-foreground'
	};
	return map[type] ?? 'bg-muted text-muted-foreground';
}

/** Truncate long text with an ellipsis. */
export function truncate(text: string, max = 160): string {
	const t = text.trim().replace(/\s+/g, ' ');
	return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Tailwind badge classes per source AI (conversation digests). */
export function sourceBadge(ai: string | null | undefined): string {
	const map: Record<string, string> = {
		'claude-code': 'bg-primary/15 text-primary',
		'claude-desktop': 'bg-primary/15 text-primary',
		copilot: 'bg-info/15 text-info',
		'github-copilot': 'bg-info/15 text-info',
		codex: 'bg-success/15 text-success',
		chatgpt: 'bg-success/15 text-success',
		grok: 'bg-muted text-muted-foreground',
		gemini: 'bg-info/15 text-info',
		dashboard: 'bg-warning/15 text-warning'
	};
	const key = (ai ?? '').toLowerCase();
	return map[key] ?? 'bg-muted text-muted-foreground';
}

/** Extract the source AI from a memory row (source column or metadata.source_ai). */
export function sourceAi(m: { source?: string | null; metadata?: unknown }): string {
	const meta = m.metadata as Record<string, unknown> | null | undefined;
	if (typeof meta?.source_ai === 'string' && meta.source_ai) return meta.source_ai;
	return m.source ?? 'unknown';
}

/** Extract the source ref (session path / share URL) from digest metadata. */
export function sourceRef(m: { metadata?: unknown }): string {
	const meta = m.metadata as Record<string, unknown> | null | undefined;
	const raw = typeof meta?.source_ref === 'string' ? meta.source_ref.trim() : '';
	if (!raw) return '';
	try {
		const url = new URL(raw);
		return url.protocol === 'http:' || url.protocol === 'https:' ? raw : '';
	} catch {
		return '';
	}
}

/** Conversation statuses with display labels. */
export const CONVERSATION_STATUSES = ['active', 'paused', 'done'] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

/** Tailwind badge classes per conversation status. */
export function statusBadge(status: string): string {
	const map: Record<string, string> = {
		active: 'bg-success/15 text-success',
		paused: 'bg-warning/15 text-warning',
		done: 'bg-muted text-muted-foreground'
	};
	return map[status] ?? map.active;
}

/** Extract the conversation status from digest metadata (default active). */
export function conversationStatus(m: { metadata?: unknown }): ConversationStatus {
	const meta = m.metadata as Record<string, unknown> | null | undefined;
	const s = typeof meta?.status === 'string' ? meta.status : 'active';
	return (CONVERSATION_STATUSES as readonly string[]).includes(s)
		? (s as ConversationStatus)
		: 'active';
}

/**
 * Human-readable conversation title. Fallback chain:
 * metadata.title → first `# ` heading in the digest content → conversation_id.
 */
export function conversationTitle(m: { metadata?: unknown; content?: string | null }): string {
	const meta = m.metadata as Record<string, unknown> | null | undefined;
	if (typeof meta?.title === 'string' && meta.title.trim()) return meta.title.trim();
	const firstLine =
		String(m.content ?? '')
			.split('\n')[0]
			?.trim() ?? '';
	const heading = firstLine.match(/^#\s+(.+)$/)?.[1];
	if (heading) return heading.trim();
	if (typeof meta?.conversation_id === 'string' && meta.conversation_id) {
		return meta.conversation_id;
	}
	return 'Untitled conversation';
}
