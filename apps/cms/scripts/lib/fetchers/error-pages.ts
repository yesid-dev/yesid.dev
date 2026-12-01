/**
 * error-pages fetcher: reads all published `error_pages` rows once and returns
 * a map keyed by status_code (status_code=0 serves as the generic fallback).
 */

import { readItems } from '@directus/sdk';
import { str, toLocalizedFields, zipLocalizedArray } from '../locale';
import { ErrorPageContentSchema } from '@repo/shared/schemas';
import type { ErrorPageContent } from '@repo/shared';
import type { FetcherContext } from './types';

export interface DirectusErrorPageTranslation {
	languages_code: string;
	label?: string | null;
	heading?: string | null;
	description?: string | null;
	browser_title?: string | null;
	suggestions?: Array<{ label: string; href: string }> | null;
}

export interface DirectusErrorPageRow {
	id: string;
	status: 'draft' | 'published' | 'archived';
	status_code: number;
	sort?: number | null;
	translations?: DirectusErrorPageTranslation[];
}

/** Pure transform: DirectusErrorPageRow -> ErrorPageContent. */
export function toErrorPageContent(raw: DirectusErrorPageRow): ErrorPageContent {
	const suggestions = zipLocalizedArray(raw.translations, 'suggestions', (enSug, loc) => ({
		label: loc.text('label'),
		href: str(enSug.href),
	}));

	return {
		...toLocalizedFields(raw.translations ?? [], [
			'label',
			'heading',
			'description',
			['browserTitle', 'browser_title', 'optional'],
		]),
		suggestions,
	};
}

/**
 * Fetch all published error_pages rows and return a Record keyed by status_code.
 * Callers derive the generic fallback from status_code=0 without a second query.
 */
export async function fetchAllErrorPages({
	client,
}: FetcherContext): Promise<Record<number, ErrorPageContent>> {
	const rows = (await client.request(
		readItems('error_pages', {
			filter: {
				status: { _eq: 'published' },
			} as unknown as Record<string, unknown>,
			fields: ['*', 'translations.*'] as unknown as (keyof DirectusErrorPageRow)[],
			limit: -1,
		}),
	)) as unknown as DirectusErrorPageRow[];

	if (rows.length === 0) {
		throw new Error(
			'[fetchAllErrorPages] no published error_pages rows found. Seed at least a status_code=0 fallback.',
		);
	}

	const result: Record<number, ErrorPageContent> = {};
	for (const row of rows) {
		result[row.status_code] = ErrorPageContentSchema.parse(toErrorPageContent(row));
	}
	return result;
}
