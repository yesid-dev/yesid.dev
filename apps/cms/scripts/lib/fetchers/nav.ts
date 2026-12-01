/**
 * nav fetcher: reads `nav_links` once, applies the site_pages visibility cascade,
 * and groups links by placement (header, menu, footer).
 *
 * Cascade rules:
 *   - A link renders only if link.status === 'published' and either page is null
 *     or page.status === 'published'.
 *   - Label prefers the link's own translation override, else the linked page title.
 *   - Href prefers page.path, falling back to link.href for page-less links.
 *   - Order is sort ascending (nulls last) with id tiebreak.
 */

import { readItems } from '@directus/sdk';
import { z } from 'zod';
import { sortNullsLast, toLocalizedString, toLocalizedStringOrUndef } from '../locale';
import { NavLinkSchema } from '@repo/shared/schemas';
import type { NavLink } from '@repo/shared';
import type { FetcherContext } from './types';

export interface DirectusNavLinkTranslation {
	languages_code: string;
	label?: string | null;
	subtitle?: string | null;
}

export interface DirectusSitePageRef {
	path?: string | null;
	status?: string | null;
	translations?: Array<{ languages_code: string; title?: string | null }>;
}

export interface DirectusNavLinkRow {
	id: string;
	status: 'draft' | 'published' | 'archived';
	placement: 'header' | 'footer' | 'menu';
	href: string;
	priority: number;
	sort?: number | null;
	/** Expanded site_pages FK; a bare UUID string fails closed because status is unknown. */
	page?: DirectusSitePageRef | string | null;
	translations?: DirectusNavLinkTranslation[];
}

export interface NavData {
	navLinks: readonly NavLink[];
	menuItems: readonly NavLink[];
	footerLinks: readonly NavLink[];
}

/** Fail-closed visibility rule for navigation rows. */
export function isRenderableNavLink(raw: DirectusNavLinkRow): boolean {
	if (raw.status !== 'published') return false;
	if (raw.page === null || raw.page === undefined) {
		return Boolean(
			raw.href?.trim() &&
				raw.translations?.some((tr) => tr.languages_code === 'en' && tr.label?.trim()),
		);
	}
	if (typeof raw.page === 'string') return false;
	return raw.page.status === 'published';
}

/** Drop non-renderable links and sort ascending (nulls last) with id tiebreak. */
export function applyNavCascade(rows: readonly DirectusNavLinkRow[]): DirectusNavLinkRow[] {
	return sortNullsLast(rows.filter(isRenderableNavLink), (row) => row.id);
}

/** Pure transform: DirectusNavLinkRow -> NavLink. */
export function toNavLink(raw: DirectusNavLinkRow): NavLink {
	const tr = (raw.translations ?? []) as ReadonlyArray<{ languages_code: string }>;
	const priority = raw.priority === 1 || raw.priority === 2 ? (raw.priority as 1 | 2) : 1;

	const page = raw.page && typeof raw.page === 'object' ? raw.page : null;
	const pageTr = (page?.translations ?? []) as ReadonlyArray<{ languages_code: string }>;

	const overrideLabel = toLocalizedStringOrUndef(tr, 'label');
	const label = overrideLabel ?? toLocalizedString(pageTr, 'title');
	const href = page?.path ? page.path : raw.href;
	const subtitleLS = toLocalizedStringOrUndef(tr, 'subtitle');

	const result: NavLink = {
		label,
		href,
		priority,
	};
	if (subtitleLS !== undefined) result.subtitle = subtitleLS;
	return result;
}

/** Fetch and validate all three placements (header, menu, footer) in one request. */
export async function fetchNavData({ client }: FetcherContext): Promise<NavData> {
	const rows = (await client.request(
		readItems('nav_links', {
			filter: {
				status: { _eq: 'published' },
			} as unknown as Record<string, unknown>,
			fields: [
				'*',
				'translations.*',
				'page.path',
				'page.status',
				'page.translations.*',
			] as unknown as (keyof DirectusNavLinkRow)[],
			sort: ['sort'],
			limit: -1,
		}),
	)) as unknown as DirectusNavLinkRow[];

	const visible = applyNavCascade(rows);

	const header = visible.filter((r) => r.placement === 'header').map(toNavLink);
	const menu = visible.filter((r) => r.placement === 'menu').map(toNavLink);
	const footer = visible.filter((r) => r.placement === 'footer').map(toNavLink);

	return {
		navLinks: z.array(NavLinkSchema).parse(header),
		menuItems: z.array(NavLinkSchema).parse(menu),
		footerLinks: z.array(NavLinkSchema).parse(footer),
	};
}
