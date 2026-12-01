/**
 * site-pages fetcher: reads the `site_pages` registry collection and returns
 * published rows only, ordered by `sort` (nulls last) with `path` tiebreak.
 */

import { readItems } from '@directus/sdk';
import { z } from 'zod';
import { SitePageSchema, type SitePage } from '@repo/shared';
import { sortNullsLast, toLocalizedFields } from '../locale';
import type { FetcherContext } from './types';

export interface DirectusSitePageTranslation {
	languages_code: string;
	title?: string | null;
}

export interface DirectusSitePageRow {
	id: string;
	status: 'draft' | 'published' | 'archived';
	path: string;
	type: 'freeform' | 'listing' | 'system';
	sort?: number | null;
	translations?: DirectusSitePageTranslation[];
}

/** Pure transform: DirectusSitePageRow -> SitePage. */
export function toSitePage(raw: DirectusSitePageRow): SitePage {
	return {
		path: raw.path,
		type: raw.type,
		...toLocalizedFields(raw.translations, ['title']),
	};
}

/** Order by `sort` ascending (nulls last) with `path` tiebreak for deterministic output. */
export function orderSitePageRows(rows: readonly DirectusSitePageRow[]): DirectusSitePageRow[] {
	return sortNullsLast(rows, (row) => row.path);
}

/** Fetch and validate all published site_pages rows. Archived rows never leave the CMS. */
export async function fetchSitePages({ client }: FetcherContext): Promise<readonly SitePage[]> {
	const rows = (await client.request(
		readItems('site_pages', {
			filter: {
				status: { _eq: 'published' },
			} as unknown as Record<string, unknown>,
			fields: [
				'id',
				'status',
				'path',
				'type',
				'sort',
				'translations.*',
			] as unknown as (keyof DirectusSitePageRow)[],
			sort: ['sort'],
			limit: -1,
		}),
	)) as unknown as DirectusSitePageRow[];

	if (rows.length === 0) {
		throw new Error(
			'[fetchSitePages] no published site_pages rows found: an empty registry would 404 the entire site. Seed/publish at least the / row.',
		);
	}

	return z.array(SitePageSchema).parse(orderSitePageRows(rows).map(toSitePage));
}
