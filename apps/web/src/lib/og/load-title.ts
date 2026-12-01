import { type AvailabilityContext } from '#lib/catalog/availability.ts';
import { createContentCatalog } from '#lib/catalog/index.ts';
import type { Locale } from '#lib/types.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import type { OgCard } from './card';
import { SHARE_CTA } from './share-copy';
import { projectCopy } from './project-copy';

export type OgType = 'blog' | 'project';

const PROJECT_EYEBROW: Record<Locale, string> = { en: 'PROJECT', fr: 'PROJET', es: 'PROYECTO' };

// Pulls the card copy for a (type, slug) pair from the content catalog.
// Returns null on miss, empty title, or any catalog error. The endpoint
// turns any null into a build-stopping [og] throw during prerender.
export function loadOgTitle(
	type: OgType,
	slug: string,
	locale: Locale,
	context: AvailabilityContext = {},
): OgCard | null {
	const catalog = createContentCatalog(context);
	try {
		if (type === 'blog') {
			const post = catalog.blog.bySlug(slug);
			const title = post?.title?.trim();
			if (!post || !title || !catalog.isAvailable({ kind: 'post', entity: post }, post.lang)) return null;
			return { eyebrow: 'BLOG', title, cta: SHARE_CTA.blog.label[post.lang], ctaTone: SHARE_CTA.blog.tone };
		}

		const project = catalog.projects.bySlug(slug);
		if (!project || !catalog.isAvailable({ kind: 'project', entity: project }, locale)) return null;
		const resolved = resolveLocale(project.title, locale);
		if (!resolved) return null;
		const { line: subtitle } = projectCopy(project, locale, catalog.meta.siteSeoDefaults().defaultDescription);
		return {
			eyebrow: PROJECT_EYEBROW[locale],
			title: resolved,
			...(subtitle && { subtitle, fullSubtitle: true }),
			cta: SHARE_CTA.project.label[locale],
			ctaTone: SHARE_CTA.project.tone,
		};
	} catch (err) {
		console.error('[og]', type, slug, err);
		return null;
	}
}
