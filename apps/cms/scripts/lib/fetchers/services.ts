/**
 * services fetcher: reads `services` with translations, deliverables, sections, prices,
 * tech stack, and expanded `projects` junction links in a single request.
 */

import { readItems } from '@directus/sdk';
import { z } from 'zod';
import {
	mapLocalizedRepeater,
	switchedOffLocales,
	toLocalizedFields,
	toLocalizedString,
	unwrapRelationId,
	withoutLocales,
} from '../locale';
import { ServiceSchema } from '@repo/shared/schemas';
import type { Service, ServicePrice, ServiceSection } from '@repo/shared';
import type { FetcherContext } from './types';
import { stackFromTechM2M, type DirectusTechStackJunctionRow } from './projects';

interface DirectusServiceTranslation {
	languages_code: string;
	show_on_site?: boolean | null;
	title?: string | null;
	subtitle?: string | null;
	description?: string | null;
	value_proposition?: string | null;
	seo_description?: string | null;
	benefit_headline?: string | null;
	impact_metric_value?: string | null;
	impact_metric_label?: string | null;
}

interface DirectusServiceDeliverableTranslation {
	languages_code: string;
	label?: string | null;
}

interface DirectusServiceDeliverable {
	id: number;
	sort: number | null;
	translations?: DirectusServiceDeliverableTranslation[];
}

interface DirectusServiceSectionTranslation {
	languages_code: string;
	title?: string | null;
	content?: string | null;
}

interface DirectusServiceSectionRow {
	id: number;
	sort: number | null;
	translations?: DirectusServiceSectionTranslation[];
}

interface DirectusServicePriceTranslation {
	languages_code: string;
	label?: string | null;
	details?: string | null;
	not_included?: string | null;
	paid_to_others?: string | null;
}

interface DirectusServicePrice {
	id: number;
	sort: number | null;
	visible: boolean;
	amount: number;
	extra: boolean;
	starting: boolean;
	monthly: boolean;
	translations?: DirectusServicePriceTranslation[];
}

interface DirectusServiceProjectJunctionRow {
	project_id?: string | { id?: string | null } | null;
}

export interface DirectusService {
	id: string;
	impact_metric_source_url?: string | null;
	impact_metric_as_of?: string | null;
	station: number;
	icon?: string | null;
	svg?: string | null;
	visible?: boolean | null;
	translations?: DirectusServiceTranslation[];
	deliverables?: DirectusServiceDeliverable[];
	sections?: DirectusServiceSectionRow[];
	prices?: DirectusServicePrice[];
	/** Normalized tech stack: M2M to tech_stack, ordered by junction `sort`. */
	tech_stack?: DirectusTechStackJunctionRow[];
	/** Expanded O2M alias over projects_services (`service_id` -> `projects`). */
	projects?: DirectusServiceProjectJunctionRow[] | null;
}

/**
 * Pure transform: DirectusService -> Service.
 * Switched-off languages fall back to English; English switched off hides the service.
 */
export function toService(row: DirectusService): Service {
	const hidden = switchedOffLocales(row.translations);
	const translations = withoutLocales(row.translations, hidden);
	const relatedProjects = (row.projects ?? [])
		.map((junction) => unwrapRelationId(junction.project_id))
		.filter((id): id is string => id !== null);
	const service: Service = {
		id: row.id,
		station: row.station,
		...toLocalizedFields(translations, ['title', 'description']),
		relatedProjects,
	};
	if (row.svg) service.svg = row.svg;
	if (row.visible !== null && row.visible !== undefined) service.visible = row.visible;
	if (hidden.has('en')) service.visible = false;
	Object.assign(
		service,
		toLocalizedFields(translations, [
			['subtitle', 'subtitle', 'optional'],
			['valueProposition', 'value_proposition', 'optional'],
			['seoDescription', 'seo_description', 'optional'],
			['benefitHeadline', 'benefit_headline', 'optional'],
		]),
	);
	const stack = stackFromTechM2M(row.tech_stack);
	if (stack.length > 0) service.stack = stack;

	const impactMetric = toLocalizedFields(translations, [
		['value', 'impact_metric_value', 'optional'],
		['label', 'impact_metric_label', 'optional'],
	]);
	if (impactMetric.value && impactMetric.label) {
		service.impactMetric = { value: impactMetric.value, label: impactMetric.label };
		if (row.impact_metric_source_url?.trim()) {
			service.impactMetric.sourceUrl = row.impact_metric_source_url.trim();
		}
		if (row.impact_metric_as_of?.trim()) {
			service.impactMetric.asOf = row.impact_metric_as_of.trim();
		}
	}

	const deliverables = mapLocalizedRepeater(row.deliverables, (d) =>
		toLocalizedString(withoutLocales(d.translations, hidden), 'label'),
	);
	if (deliverables.length > 0) service.deliverables = deliverables;

	const sections = mapLocalizedRepeater(
		row.sections,
		(s): ServiceSection =>
			toLocalizedFields(withoutLocales(s.translations, hidden), ['title', 'content']),
	);
	if (sections.length > 0) service.sections = sections;

	// A price that is not on the site stays out of the export, so it never reaches the built pages.
	const prices = mapLocalizedRepeater(
		(row.prices ?? []).filter((price) => price.visible),
		(price): ServicePrice => ({
			key: String(price.id),
			amount: price.amount,
			extra: price.extra,
			starting: price.starting,
			monthly: price.monthly,
			...toLocalizedFields(withoutLocales(price.translations, hidden), [
				'label',
				'details',
				['notIncluded', 'not_included', 'optional'],
				['paidToOthers', 'paid_to_others', 'optional'],
			]),
		}),
	);
	if (prices.length > 0) service.prices = prices;

	return service;
}

/** Fetch and validate all services with relatedProjects expanded in one request. */
export async function fetchServices({ client }: FetcherContext): Promise<readonly Service[]> {
	const rawServices = (await client.request(
		readItems('services', {
			fields: [
				'*',
				{ translations: ['*'] } as unknown as string,
				{ deliverables: ['id', 'sort', { translations: ['*'] }] } as unknown as string,
				{ sections: ['id', 'sort', { translations: ['*'] }] } as unknown as string,
				{ prices: ['*', { translations: ['*'] }] } as unknown as string,
				{ tech_stack: ['sort', { tech_stack_id: ['id', 'name'] }] } as unknown as string,
				{ projects: ['project_id'] } as unknown as string,
			],
			limit: -1,
		}),
	)) as unknown as DirectusService[];

	return z.array(ServiceSchema).parse(rawServices.map(toService));
}
