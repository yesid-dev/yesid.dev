import { error, type RequestHandler } from '@sveltejs/kit';
import { loadOgTitle, type OgType } from '#lib/og/load-title.ts';
import { ogSlugParam, parseOgSlugParam } from '#lib/og/og-path.ts';
import { inlinedOgFontFiles } from '#lib/og/font-files.ts';
import { createOgCardRenderer, type OgCardRenderer } from '#lib/og/render.ts';
import { ogBlogRows, projectEntries } from '#lib/server/prerender-entries.ts';
import { createContentCatalog } from '#lib/catalog/index.ts';
import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { type AvailabilityContext } from '#lib/catalog/availability.ts';

// Prerender every known blog and project card into deployment-static PNGs.
export const prerender = entries().length > 0;

export function entries(context: AvailabilityContext = {}): Array<{ type: OgType; slug: string }> {
	return [
		...ogBlogRows(context).map(({ slug, locale }) => ({
			type: 'blog' as const,
			slug: ogSlugParam('blog', slug, locale),
		})),
		...projectEntries(context).map(({ slug, lang }) => ({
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

export function _createOgHandler(context: AvailabilityContext = {}): RequestHandler {
	const content = createContentCatalog(context);
	return async (event) => {
		const { type, slug } = event.params as { type: OgType; slug: string };

		// Throw on any bad parse, missing title, or render failure so prerender cannot write HTML at a .png path.
		const parsed = parseOgSlugParam(type, slug);
		if (!parsed) {
			throw new Error(`[og] invalid slug parameter for ${type}: "${slug}"`);
		}
		const { baseSlug } = parsed;
		const post = type === 'blog' ? content.blog.bySlug(baseSlug) : undefined;
		const project = type === 'project' ? content.projects.bySlug(baseSlug) : undefined;
		const locale = post?.lang ?? parsed.locale;
		if (type === 'blog') {
			if (!post || !content.isAvailable({ kind: 'post', entity: post }, locale)) error(404, 'Not found');
		} else {
			if (!project || !content.isAvailable({ kind: 'project', entity: project }, locale)) error(404, 'Not found');
		}

		const titleResult = loadOgTitle(type, baseSlug, locale, context);
		if (!titleResult) {
			throw new Error(`[og] missing title for ${type}: "${baseSlug}" (${locale})`);
		}

		try {
			const png = cardRenderer().png(titleResult);
			return new Response(png as BodyInit, { status: 200, headers: HAPPY_HEADERS });
		} catch (cause) {
			throw new Error(`[og] render failed for ${type}: "${baseSlug}" (${locale})`, { cause });
		}
	};
}

export const GET: RequestHandler = _createOgHandler();
