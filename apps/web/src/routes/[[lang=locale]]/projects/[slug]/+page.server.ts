// Server-only project detail loader so hydration reuses __data.json.
import { error } from '@sveltejs/kit';
import { prepareReadme, renderGithubReadme } from '#lib/server/markdown.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { projectEntries } from '#lib/server/prerender-entries.ts';
import { collectCodeHighlights, prepareTableBlocksForDocs } from '#lib/server/code-highlights.ts';
import type { Service } from '#lib/types.ts';

export const entries = projectEntries;
export const prerender = entries().length > 0;

export async function load(
	{
		params,
		fetch,
		url,
	}: { params: { slug: string; lang?: string }; fetch: typeof globalThis.fetch; url: URL },
	catalog: ContentCatalog = defaultCatalog,
) {
	const locale = localeFromParams(params, url.pathname);
	const project = catalog.projects.bySlug(params.slug);

	if (!project || !catalog.isAvailable({ kind: 'project', entity: project }, locale)) {
		error(404, 'Project not found');
	}

	const services: Service[] = project.relatedServices
		.map((id) => catalog.services.byId(id))
		.filter((s): s is Service => s !== undefined);

	const serviceSvgContents = catalog.services.svgContents(services);

	const docs = [
		resolveLocale(project.description, locale),
		...project.sections.map((section) => resolveLocale(section.content, locale)),
	];

	const [rawReadme, codeHighlights] = await Promise.all([
		renderGithubReadme(project.readmeUrl, fetch),
		collectCodeHighlights(docs),
	]);
	const { readme, readmeToc } = prepareReadme(rawReadme);
	const preparedTables = prepareTableBlocksForDocs(docs);

	return {
		project,
		services,
		serviceSvgContents,
		readme,
		readmeToc,
		codeHighlights,
		preparedTables,
	};
}
