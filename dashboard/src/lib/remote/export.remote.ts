import { query } from '$app/server';
import { listNamespaces, listRelations, queryMemories, findEntities } from '@sepia/shared';
import { db } from '$lib/server/db';
import { requireAuth } from '$lib/server/auth';

/** Page size for the export sweeps (the shared readers cap at 10k per call). */
const PAGE_SIZE = 500;
/** Hard stop per sweep so a pathological page loop can't run forever. */
const MAX_ROWS = 100_000;

type Sql = ReturnType<typeof db>;

/**
 * Full data export: all namespaces, entities, memories (active AND archived),
 * and relations. Used by the Settings page for JSON/Markdown download.
 *
 * Every collection pages to completion (or the cap) and the result reports
 * `truncated` plus row counts, so a capped export is never silently partial.
 */
export const exportAll = query(async () => {
	const user = await requireAuth();
	const sql = db();
	const [namespaces, relations, entities, activeMemories, archivedMemories] = await Promise.all([
		listNamespaces(sql, user.id),
		allRelations(sql, user.id),
		allEntities(sql, user.id),
		allMemories(sql, user.id, false),
		allMemories(sql, user.id, true)
	]);
	const memories = [...activeMemories.rows, ...archivedMemories.rows];
	return {
		namespaces,
		entities: entities.rows,
		memories,
		relations: relations.rows,
		truncated:
			entities.truncated ||
			activeMemories.truncated ||
			archivedMemories.truncated ||
			relations.truncated,
		counts: {
			namespaces: namespaces.length,
			entities: entities.rows.length,
			memories: memories.length,
			relations: relations.rows.length
		}
	};
});

/** Page a reader until a short page comes back, or the cap is hit. */
async function paginate<T>(
	fetchPage: (limit: number, offset: number) => Promise<T[]>
): Promise<{ rows: T[]; truncated: boolean }> {
	const rows: T[] = [];
	for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
		const page = await fetchPage(PAGE_SIZE, offset);
		rows.push(...page);
		if (page.length < PAGE_SIZE) return { rows, truncated: false };
	}
	// At the cap exactly: probe one row to tell "100k total" from "more than 100k".
	const probe = await fetchPage(1, MAX_ROWS);
	return { rows, truncated: probe.length > 0 };
}

function allEntities(sql: Sql, ownerId: string) {
	return paginate((limit, offset) =>
		findEntities(sql, ownerId, undefined, undefined, undefined, limit, offset)
	);
}

/** One archived-state sweep; the caller combines both so no memory is dropped. */
function allMemories(sql: Sql, ownerId: string, archived: boolean) {
	return paginate((limit, offset) => queryMemories(sql, ownerId, { archived, limit, offset }));
}

function allRelations(sql: Sql, ownerId: string) {
	return paginate((limit, offset) => listRelations(sql, ownerId, { limit, offset }));
}
