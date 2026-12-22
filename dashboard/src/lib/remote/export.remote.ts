import { form, query } from '$app/server';
import * as v from 'valibot';
import { ImportInput, exportData, importData, type ImportBundle } from '@sepia/shared';
import { db } from '$lib/server/db';
import { requireAuth } from '$lib/server/auth';

/**
 * Full data export: all namespaces, entities, memories (active AND archived),
 * their entity links, and relations, with row counts and a `truncated` flag.
 * Used by the Settings page for JSON/Markdown download.
 */
export const exportAll = query(async () => {
	const user = await requireAuth();
	return exportData(db(), user.id);
});

/**
 * Restore an exported bundle. A form (not a command): the document and the
 * conflict mode are form inputs, so the import still submits without JavaScript.
 * `mode` decides what an existing row means: skip (default), replace, or fail.
 */
export const importAll = form(
	v.object({
		document: v.pipe(v.string(), v.trim(), v.minLength(1, 'Paste or choose a JSON export')),
		mode: v.optional(v.picklist(['skip', 'replace', 'fail']), 'skip')
	}),
	async ({ document, mode }) => {
		const user = await requireAuth();

		let parsed: unknown;
		try {
			parsed = JSON.parse(document);
		} catch {
			throw new Error('Import file is not valid JSON');
		}

		let bundle: ImportBundle;
		try {
			bundle = v.parse(ImportInput, parsed);
		} catch (error) {
			if (error instanceof v.ValiError) {
				throw new Error(`Import file is not a Sepia export: ${v.summarize(error.issues)}`);
			}
			throw error;
		}

		return importData(db(), user.id, bundle, { mode });
	}
);
