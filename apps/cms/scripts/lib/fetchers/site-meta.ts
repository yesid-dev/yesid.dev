/**
 * site-meta fetcher: reads the Directus `site_meta` singleton once, flattens its
 * translations into LocalizedString, and derives both SiteMeta and SiteSeoDefaults.
 */

import { readSingleton } from '@directus/sdk';
import { toLocalizedFields } from '../locale';
import { SiteMetaSchema, SiteSeoDefaultsSchema } from '@repo/shared/schemas';
import type { SiteMeta, SiteSeoDefaults } from '@repo/shared';
import type { FetcherContext } from './types';

export interface DirectusSiteMetaTranslation {
	languages_code: string;
	tagline?: string | null;
	description?: string | null;
	default_description?: string | null;
	owner_job_title?: string | null;
}

export interface DirectusSiteMetaRow {
	id: number;
	name: string;
	email: string;
	github_url: string;
	linkedin_url?: string | null;
	upwork_url?: string | null;
	owner_name: string;
	owner_locality: string;
	owner_region: string;
	owner_country: string;
	owner_phone?: string | null;
	owner_knows_about: string[] | string | null;
	default_og_image: string | null;
	theme_color: string;
	translations?: DirectusSiteMetaTranslation[];
}

export interface SiteMetaBundle {
	siteMeta: SiteMeta;
	siteSeoDefaults: SiteSeoDefaults;
}

/** Pure transform: DirectusSiteMetaRow -> SiteMeta. */
export function toSiteMeta(row: DirectusSiteMetaRow): SiteMeta {
	const links: SiteMeta['links'] = {
		email: row.email,
		github: row.github_url,
		...(row.linkedin_url && { linkedin: row.linkedin_url }),
		...(row.upwork_url && { upwork: row.upwork_url }),
	};
	// Directus cast-csv returns string[] in REST; tolerate a raw CSV fallback too.
	const rawKnowsSource = row.owner_knows_about ?? [];
	const rawKnows: readonly string[] =
		typeof rawKnowsSource === 'string' ? rawKnowsSource.split(',') : rawKnowsSource;
	const knowsAbout = rawKnows.map((s) => s.trim()).filter(Boolean);
	// Public on purpose: the phone is published in search-engine JSON-LD only.
	const phone = row.owner_phone?.trim();
	return {
		name: row.name,
		...toLocalizedFields(row.translations, ['tagline', 'description']),
		links,
		owner: {
			name: row.owner_name,
			...toLocalizedFields(row.translations, [['jobTitle', 'owner_job_title']]),
			...(phone && { phone }),
			address: {
				locality: row.owner_locality,
				region: row.owner_region,
				country: row.owner_country,
			},
			knowsAbout,
		},
	};
}

/** Pure transform: DirectusSiteMetaRow -> SiteSeoDefaults. */
export function toSiteSeoDefaults(row: DirectusSiteMetaRow): SiteSeoDefaults {
	return {
		defaultOgImage: row.default_og_image,
		themeColor: row.theme_color,
		...toLocalizedFields(row.translations, [['defaultDescription', 'default_description']]),
	};
}

/** Fetch `site_meta` once and validate both SiteMeta and SiteSeoDefaults. */
export async function fetchSiteMetaBundle({ client }: FetcherContext): Promise<SiteMetaBundle> {
	const row = (await client.request(
		readSingleton('site_meta', {
			fields: [
				'id',
				'name',
				'email',
				'github_url',
				'linkedin_url',
				'upwork_url',
				'owner_name',
				'owner_locality',
				'owner_region',
				'owner_country',
				'owner_phone',
				'owner_knows_about',
				'default_og_image',
				'theme_color',
				{
					translations: [
						'languages_code',
						'tagline',
						'description',
						'default_description',
						'owner_job_title',
					],
				} as unknown as string,
			],
		}),
	)) as unknown as DirectusSiteMetaRow;
	return {
		siteMeta: SiteMetaSchema.parse(toSiteMeta(row)),
		siteSeoDefaults: SiteSeoDefaultsSchema.parse(toSiteSeoDefaults(row)),
	};
}
