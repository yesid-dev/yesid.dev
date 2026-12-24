// Enumerate available catalog rows for SvelteKit and generated OG paths.
import { catalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { availableLocales, groupBlogTranslations } from '#lib/blog/translations.ts';
import type { Locale } from '#lib/types.ts';
const langParamFor = (locale: Locale): string => locale === 'en' ? '' : locale;

export function localeEntries(path = '/', content: ContentCatalog = catalog): Array<{ lang: string }> {
	return content.isPathPublished(path) ? content.locales.map((locale) => ({ lang: langParamFor(locale) })) : [];
}
export function ogBlogRows(content: ContentCatalog = catalog) {
	return groupBlogTranslations(content.blog.all()).flatMap((group) => availableLocales(group).map(({ locale, post }) => ({ locale, slug: post.slug })));
}
export function blogEntries(content: ContentCatalog = catalog): Array<{ lang: string; slug: string }> {
	return ogBlogRows(content).map(({ locale, slug }) => ({ lang: langParamFor(locale), slug }));
}
export function projectEntries(content: ContentCatalog = catalog): Array<{ lang: string; slug: string }> {
	return content.locales.flatMap((locale) => content.projects.available(locale).map((project) => ({ lang: langParamFor(locale), slug: project.slug })));
}
export function serviceEntries(content: ContentCatalog = catalog): Array<{ lang: string; id: string }> {
	return content.locales.flatMap((locale) => content.services.available(locale).map((service) => ({ lang: langParamFor(locale), id: service.id })));
}
export function legalEntries(content: ContentCatalog = catalog): Array<{ lang: string; slug: string }> {
	return content.legal.all().flatMap((page) =>
		content.locales.map((locale) => ({ lang: langParamFor(locale), slug: page.slug })),
	);
}
