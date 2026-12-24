import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { uniqueSorted } from '#lib/utils/collections.ts';
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/projects')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load({ params = {} }: { params?: { lang?: string } }, catalog: ContentCatalog = defaultCatalog) {
	const locale = localeFromParams(params);
	const services = catalog.services.available(locale);
	const projects = catalog.projects.available(locale);
	const projectsPage = catalog.content.projectsPage();
	const offered = new Set(services.map((service) => service.id));

	return {
		projects,
		stackItems: uniqueSorted(projects.flatMap((project) => project.stack)),
		serviceIds: uniqueSorted(projects.flatMap((project) => project.relatedServices.filter((id) => offered.has(id)))),
		services,
		serviceSvgContents: catalog.services.svgContents(services),
		projectsPage,
	};
}
