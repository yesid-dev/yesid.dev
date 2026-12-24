import { error, type RequestHandler } from '@sveltejs/kit';
import { loadOgCard, type OgType } from '#lib/og/load-title.ts';
import { ogSlugParam, parseOgSlugParam } from '#lib/og/og-path.ts';
import { inlinedOgFontFiles } from '#lib/og/font-files.ts';
import { createOgCardRenderer, type OgCardRenderer } from '#lib/og/render.ts';
import { ogBlogRows, projectEntries } from '#lib/server/prerender-entries.ts';
import { catalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { localeFromParams } from '#lib/utils/locale-routing.ts';

// Prerender every known blog and project card into deployment-static PNGs.
export const prerender = entries().length > 0;

export function entries(content: ContentCatalog = catalog): Array<{ type: OgType; slug: string }> {
	return [
		...ogBlogRows(content).map(({ slug, locale }) => ({
			type: 'blog' as const,
			slug: ogSlugParam('blog', slug, locale),
		})),
		...projectEntries(content).map(({ slug, lang }) => ({
			type: 'project' as const,
			slug: ogSlugParam('project', slug, localeFromParams({ lang })),
		})),
	];
}

const HAPPY_HEADERS = {
	'content-type': 'image/png',
};

let renderer: OgCardRenderer | undefined;
const cardRenderer = () => (renderer ??= createOgCardRenderer(inlinedOgFontFiles()));

export function _createOgHandler(content: ContentCatalog = catalog): RequestHandler {
	return async (event) => {
		const { type, slug } = event.params as { type: OgType; slug: string };

		// Throw on any bad parse, missing title, or render failure so prerender cannot write HTML at a .png path.
		const parsed = parseOgSlugParam(type, slug);
		if (!parsed) {
			throw new Error(`[og] invalid slug parameter for ${type}: "${slug}"`);
		}
		const { baseSlug, locale } = parsed;
		const card = loadOgCard(type, baseSlug, locale, content);
		if (!card) error(404, 'Not found');

		try {
			const png = cardRenderer().png(card);
			return new Response(png as BodyInit, { status: 200, headers: HAPPY_HEADERS });
		} catch (cause) {
			throw new Error(`[og] render failed for ${type}: "${slug}"`, { cause });
		}
	};
}

export const GET: RequestHandler = _createOgHandler();
