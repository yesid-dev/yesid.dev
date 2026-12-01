/**
 * legal-pages fetcher: reads the `legal_pages` collection and returns
 * published rows only, ordered by `sort` (then id), with table cells sanitized.
 */

import { readItems } from '@directus/sdk';
import {
	LegalPageSchema,
	sanitizeDocTables,
	type BlockEditorDoc,
	type LegalPage,
} from '@repo/shared';
import { toLocalizedFields } from '../locale';
import type { FetcherContext } from './types';

export interface DirectusLegalPageTranslation {
	languages_code: string;
	title?: string | null;
	body?: BlockEditorDoc | null;
}

export interface DirectusLegalPageRow {
	id: string;
	status?: string;
	sort?: number | null;
	translations?: DirectusLegalPageTranslation[];
}

/** Pure transform: DirectusLegalPageRow -> LegalPage. */
export function toLegalPage(raw: DirectusLegalPageRow): LegalPage {
	const tr = raw.translations ?? [];
	const body: Partial<LegalPage['body']> = {};
	for (const row of tr) {
		if (row.body === null || row.body === undefined) continue;
		if (row.languages_code === 'en' || row.languages_code === 'fr' || row.languages_code === 'es') {
			body[row.languages_code] = Array.isArray(row.body.blocks)
				? sanitizeDocTables(row.body)
				: row.body;
		}
	}
	return {
		slug: raw.id,
		...toLocalizedFields(tr, ['title']),
		body: body as LegalPage['body'],
	};
}

/** Fetch and validate all published legal pages, sort ascending (id tiebreak). */
export async function fetchLegalPages({ client }: FetcherContext): Promise<readonly LegalPage[]> {
	const rows = (await client.request(
		readItems('legal_pages', {
			fields: [
				'id',
				'status',
				'sort',
				{ translations: ['languages_code', 'title', 'body'] } as unknown as string,
			],
			filter: { status: { _eq: 'published' } },
			sort: ['sort', 'id'],
			limit: -1,
		}),
	)) as unknown as DirectusLegalPageRow[];
	return rows.map((row) => LegalPageSchema.parse(toLegalPage(row)));
}
