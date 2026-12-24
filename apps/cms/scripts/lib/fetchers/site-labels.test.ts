import { describe, expect, it } from 'bun:test';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { SiteLabelsSchema } from '@repo/shared/schemas';
import { toSiteLabels } from './site-labels';

type Row = Parameters<typeof toSiteLabels>[0];

/** A translation whose every column holds its own name. */
function namedColumns(languages_code: string, read = new Set<string>()) {
	return new Proxy({ languages_code } as Record<string, unknown> & { languages_code: string }, {
		get(row, column) {
			if (column === 'languages_code') return row.languages_code;
			read.add(String(column));
			return String(column);
		},
	});
}

const snapshotFields = new Set(
	readdirSync(resolve(import.meta.dirname, '../../../directus/snapshot/fields/site_labels_translations')).map((file) =>
		file.replace(/\.json$/, ''),
	),
);

describe('site labels', () => {
	it('reads each label from its own column, and the CMS schema holds exactly those columns', () => {
		const read = new Set<string>();
		const labels = toSiteLabels({ id: 'labels', translations: [namedColumns('en', read)] });
		expect(() => SiteLabelsSchema.parse(labels)).not.toThrow();
		expect([...read].filter((column) => !snapshotFields.has(column))).toEqual([]);
		expect([...snapshotFields].filter((field) => !read.has(field) && !/^(id|languages_code|site_labels_id|grp_.*)$/.test(field))).toEqual([]);
		expect(JSON.stringify(labels).match(/"en":"/g)).toHaveLength(read.size);
	});

	it('names a column after the label path, with the exceptions the CMS uses', () => {
		const labels = toSiteLabels({ id: 'labels', translations: [namedColumns('en')] });
		expect(labels.blogChrome.listing.toPersonalLabel.en).toBe('blog_chrome_listing_to_personal_label');
		expect(labels.ui.topics['ai-assisted-development'].en).toBe('ui_topic_ai_assisted_development');
		expect(labels.ui.diagramFailure.en).toBe('label_diagram_failure');
		expect(labels.transit.stateLive.en).toBe('hero_transit_state_live');
		expect(labels.transit.minutes.en).toBe('hero_transit_age_minutes_plural');
		expect(labels.projectsChrome.listing.filters.filtersLabel.en).toBe('projects_chrome_listing_filters_label');
		expect(labels.servicesChrome.listing.stationShortLabels['data-pipeline'].en).toBe('services_chrome_listing_station_short_data_pipeline');
	});

	it('keeps each language as written and does not fill in a missing one', () => {
		const labels = toSiteLabels({
			id: 'labels',
			translations: [
				{ languages_code: 'en', footer_chrome_footer_connect_label: 'Elsewhere', a11y_carousel_prev: 'Previous projects' },
				{ languages_code: 'fr', footer_chrome_footer_connect_label: 'Mes liens' },
				{ languages_code: 'es', footer_chrome_footer_connect_label: 'Mis enlaces' },
			],
		});
		expect(labels.footerChrome.footer.connectLabel).toEqual({ en: 'Elsewhere', fr: 'Mes liens', es: 'Mis enlaces' });
		expect(labels.a11y.carouselPrev).toEqual({ en: 'Previous projects' });
	});

	it('leaves out an optional label that the CMS keeps empty', () => {
		const row = new Proxy(namedColumns('en'), {
			get: (columns, column) => (column === 'a11y_photo_credit' ? '' : Reflect.get(columns, column)),
		});
		const labels = toSiteLabels({ id: 'labels', translations: [row] });
		expect(labels.a11y).not.toHaveProperty('photoCredit');
		expect(() => SiteLabelsSchema.parse(labels)).not.toThrow();
	});

	it('pairs the article rail labels with their link addresses', () => {
		const row: Row = {
			id: 'labels',
			blog_chrome_detail_rail_services_href: '/services/sql-development',
			blog_chrome_detail_rail_route_about_href: '  ',
			translations: [namedColumns('en')],
		};
		const { workWithMe, routes } = toSiteLabels(row).blogChrome.detail.entryRail;
		expect(workWithMe.primary).toEqual({ label: { en: 'blog_chrome_detail_rail_services_label' }, href: '/services/sql-development' });
		expect(workWithMe.secondary.href).toBe('/contact');
		expect(routes.links.map((link) => link.href)).toEqual(['/about', '/projects', '/services', '/contact']);
	});
});
