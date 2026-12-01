import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { deriveProjectFacets } from '#lib/projects/project-facets.ts';
import { catalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/projects')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load({ params = {} }: { params?: { lang?: string } }) {
	const locale = localeFromParams(params);
	const services = catalog.services.available(locale);
	const projects = catalog.projects.available(locale);
	const projectsPage = catalog.content.projectsPage();
	const { stackItems, serviceIds } = deriveProjectFacets(projects, locale);

	return {
		projects,
		stackItems,
		serviceIds,
		services,
		serviceSvgContents: catalog.services.svgContents(services),
		projectsPage,
	};
}
