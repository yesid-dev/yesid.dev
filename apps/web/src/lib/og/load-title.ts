import type { ContentCatalog } from '#lib/catalog/index.ts';
import type { Locale } from '#lib/types.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import type { OgCard } from './card';
import { SHARE_CTA } from './share-copy';
import { projectCopy } from './project-copy';

export type OgType = 'blog' | 'project';

const PROJECT_EYEBROW: Record<Locale, string> = { en: 'PROJECT', fr: 'PROJET', es: 'PROYECTO' };

/**
 * The share card copy of an available post or project, or undefined when there is none.
 * An available entity without a title throws, so prerender stops instead of writing a blank card.
 */
export function loadOgCard(type: OgType, slug: string, locale: Locale, content: ContentCatalog): OgCard | undefined {
	if (type === 'blog') {
		const post = content.blog.find(slug);
		if (!post) return undefined;
		return {
			eyebrow: 'BLOG',
			title: requireTitle(post.title, type, slug, post.lang),
			cta: SHARE_CTA.blog.label[post.lang],
			ctaTone: SHARE_CTA.blog.tone,
		};
	}

	const project = content.projects.find(slug, locale);
	if (!project) return undefined;
	const { line: subtitle } = projectCopy(project, locale, content.meta.siteSeoDefaults().defaultDescription);
	return {
		eyebrow: PROJECT_EYEBROW[locale],
		title: requireTitle(resolveLocale(project.title, locale), type, slug, locale),
		...(subtitle && { subtitle, fullSubtitle: true }),
		cta: SHARE_CTA.project.label[locale],
		ctaTone: SHARE_CTA.project.tone,
	};
}

function requireTitle(title: string, type: OgType, slug: string, locale: Locale): string {
	const text = title.trim();
	if (!text) throw new Error(`[og] missing title for ${type}: "${slug}" (${locale})`);
	return text;
}
