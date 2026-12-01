// Server-only loader for /services/[id] so CMS reads hydrate via __data.json.
import { error } from '@sveltejs/kit';
import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { catalog } from '#lib/catalog/index.ts';
import { serviceEntries } from '#lib/server/prerender-entries.ts';

export const entries = serviceEntries;
export const prerender = entries().length > 0;

export function load({ params }: { params: { id: string; lang?: string } }) {
	const locale = localeFromParams(params);
	const service = catalog.services.byId(params.id);

	if (!service || !catalog.isAvailable({ kind: 'service', entity: service }, locale)) {
		error(404, 'Service not found');
	}

	const services = catalog.services.available(locale);
	const adjacent = catalog.services.adjacent(params.id, locale);
	const relatedProjects = catalog.projects.byService(params.id, locale);

	return {
		service,
		services,
		prev: adjacent.prev,
		next: adjacent.next,
		relatedProjects,
		serviceSvgContents: catalog.services.svgContents(services),
	};
}
