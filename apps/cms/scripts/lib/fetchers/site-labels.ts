/**
 * Reads the site_labels singleton. `SiteLabelsSchema` is the only list of labels: each one lives in
 * the column named after its path, so `blogChrome.listing.toPersonalLabel` is
 * `blog_chrome_listing_to_personal_label`.
 */
import { z } from 'zod';
import {
	LocalizedStringSchema,
	SiteLabelsSchema,
	type BlogEntryRail,
	type LocalizedString,
	type SiteLabels,
} from '@repo/shared/schemas';
import { hrefOr, toLocalizedFields, toLocalizedString, toLocalizedStringOrUndef } from '../locale';
import { fetchBlockSingleton } from './singleton';
import type { FetcherContext } from './types';

type Translations = ReadonlyArray<Record<string, unknown> & { languages_code: string }>;

/** Columns whose name differs from their path. A group applies to every label inside it. */
const COLUMN_NAMES: Record<string, string> = {
	'ui.topics': 'ui_topic',
	'ui.languageNames': 'ui_language_name',
	'ui.diagramFailure': 'label_diagram_failure',
	'servicesChrome.listing.stationShortLabels': 'services_chrome_listing_station_short',
	'projectsChrome.listing.filters.filtersLabel': 'projects_chrome_listing_filters_label',
	'blogChrome.listing.filters.filtersLabel': 'blog_chrome_listing_filters_label',
	transit: 'hero_transit',
	'transit.second': 'hero_transit_age_second_singular',
	'transit.seconds': 'hero_transit_age_seconds_plural',
	'transit.minute': 'hero_transit_age_minute_singular',
	'transit.minutes': 'hero_transit_age_minutes_plural',
};

const snakeCase = (key: string) => key.replace(/-/g, '_').replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

function readLabels(schema: z.ZodObject, tr: Translations, path = '', column = ''): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(schema.shape as Record<string, z.ZodType>).flatMap(([key, child]) => {
			const childPath = path ? `${path}.${key}` : key;
			const childColumn = COLUMN_NAMES[childPath] ?? (column ? `${column}_${snakeCase(key)}` : snakeCase(key));
			if (child === LocalizedStringSchema) return [[key, toLocalizedString(tr, childColumn)]];
			if (child instanceof z.ZodOptional && child.unwrap() === LocalizedStringSchema) {
				const label = toLocalizedStringOrUndef(tr, childColumn);
				return label ? [[key, label]] : [];
			}
			// The article rail pairs its labels with link addresses, so it is read on its own.
			if (childPath === 'blogChrome.detail.entryRail') return [];
			if (!(child instanceof z.ZodObject)) throw new Error(`SiteLabelsSchema.${childPath} is neither a label nor a group`);
			return [[key, readLabels(child, tr, childPath, childColumn)]];
		}),
	);
}

const RAIL_HREF_FIELDS = [
	'blog_chrome_detail_rail_services_href',
	'blog_chrome_detail_rail_contact_href',
	'blog_chrome_detail_rail_route_about_href',
	'blog_chrome_detail_rail_route_case_studies_href',
	'blog_chrome_detail_rail_route_services_href',
	'blog_chrome_detail_rail_route_contact_href',
] as const;

type SiteLabelsRow = { id: string; translations?: Translations } & {
	[K in (typeof RAIL_HREF_FIELDS)[number]]?: string | null;
};

function toBlogEntryRail(raw: SiteLabelsRow, tr: Translations): BlogEntryRail {
	const link = (label: { label: LocalizedString }, value: string | null | undefined, fallback: string) => ({
		...label,
		href: hrefOr(value, fallback),
	});
	return {
		workWithMe: {
			...toLocalizedFields(tr, [
				['title', 'blog_chrome_detail_rail_work_title'],
				['prompt', 'blog_chrome_detail_rail_work_prompt'],
			]),
			primary: link(
				toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_services_label']]),
				raw.blog_chrome_detail_rail_services_href,
				'/services',
			),
			secondary: link(
				toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_contact_label']]),
				raw.blog_chrome_detail_rail_contact_href,
				'/contact',
			),
		},
		routes: {
			...toLocalizedFields(tr, [['title', 'blog_chrome_detail_rail_routes_title']]),
			links: [
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_about_label']]),
					raw.blog_chrome_detail_rail_route_about_href,
					'/about',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_case_studies_label']]),
					raw.blog_chrome_detail_rail_route_case_studies_href,
					'/projects',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_services_label']]),
					raw.blog_chrome_detail_rail_route_services_href,
					'/services',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_contact_label']]),
					raw.blog_chrome_detail_rail_route_contact_href,
					'/contact',
				),
			],
		},
	};
}

export function toSiteLabels(raw: SiteLabelsRow): SiteLabels {
	const tr = raw.translations ?? [];
	const labels = readLabels(SiteLabelsSchema, tr) as SiteLabels;
	labels.blogChrome.detail.entryRail = toBlogEntryRail(raw, tr);
	return labels;
}

export async function fetchSiteLabels({ client }: FetcherContext): Promise<SiteLabels> {
	const row = await fetchBlockSingleton<SiteLabelsRow>(
		client,
		'site_labels',
		'fetchSiteLabels/site_labels',
		['id', ...RAIL_HREF_FIELDS, { translations: ['*'] }],
	);
	return SiteLabelsSchema.parse(toSiteLabels(row));
}
