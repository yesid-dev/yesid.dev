import { describe, expect, it } from 'vitest';
import { catalog, createContentCatalog } from '#lib/catalog/index.ts';
import { load } from './+layout.server';

function callLoad(routeId: string | null = '/', params: Record<string, string> = {}, pathname = '/') {
	const result = load({
		route: { id: routeId },
		params,
		url: new URL(`https://yesid.dev${pathname}`),
	} as Parameters<typeof load>[0]);
	if (!result?.seo) throw new Error('Expected layout data and SEO');
	return { ...result, seo: result.seo };
}

describe('generated layout data', () => {
	it('returns navigation placements, error copy, and SEO from the catalog', () => {
		const result = callLoad();
		expect(result.headerLinks).toEqual(catalog.nav.byPlacement('header'));
		expect(result.footerLinks).toEqual(catalog.nav.byPlacement('footer'));
		expect(result.footerServices.map((service) => service.href)).toEqual(
			expect.arrayContaining([
				'/services/web-development',
				'/services/data-pipeline',
				'/services/analytics-reporting',
				'/services/database-engineering',
			]),
		);
		expect(result.menuClientProjects.map((project) => project.href)).toEqual(
			expect.arrayContaining(['/projects/cafe-arona', '/projects/vitreva']),
		);
		expect(result.menuOwnProjects.map((project) => project.href)).toEqual(
			expect.arrayContaining(['/projects/transit-data-pipeline', '/projects/yesid-dev']),
		);
		expect(result.menuItems).toEqual(catalog.nav.byPlacement('menu'));
		expect(result.errorPage).toEqual(catalog.content.errorPage());
		expect(result.seo.canonical).toBe('https://yesid.dev');
		expect(result.themeColor).toBe(catalog.meta.siteSeoDefaults().themeColor);
	});

	it.each(['', '/fr', '/es'])('rejects an unpublished %s site page', (prefix) => {
		expect(() => callLoad('/[[lang=locale]]/missing', {}, `${prefix}/missing`)).toThrow(
			expect.objectContaining({ status: 404 }),
		);
	});

	it.each(['en', 'fr', 'es'] as const)('threads %s through a published route', (locale) => {
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const result = callLoad('/[[lang=locale]]/about', { lang: locale === 'en' ? '' : locale }, `${prefix}/about`);
		expect(result.locale).toBe(locale);
		expect(result.seo.canonical).toBe(`https://yesid.dev${prefix}/about`);
	});

	it.each([
		['/projects/[slug]', { slug: 'missing' }, '/projects/missing'],
		['/services/[id]', { id: 'missing' }, '/services/missing'],
		['/blog/[slug]', { slug: 'missing' }, '/blog/missing'],
	] as const)('keeps missing %s detail URLs at 404 before SEO resolution', (route, params, path) => {
		expect(() => callLoad(route, { ...params }, path)).toThrow(expect.objectContaining({ status: 404 }));
	});

	it('can render error SEO for an unmatched URL without rethrowing the site pages registry gate', () => {
		const result = callLoad(null, {}, '/fr/missing');
		expect(result.locale).toBe('fr');
		expect(result.seo.noIndex).toBe(true);
	});

	it.each(['en', 'fr', 'es'] as const)('returns 404 for a published legal registry row without content in %s', (locale) => {
		const page = catalog.legal.all()[0]!;
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const content = createContentCatalog({ legalPages: [] });
		expect(() =>
			load(
				{
					route: { id: '/[[lang=locale]]/legal/[slug]' },
					params: { slug: page.slug, lang: locale },
					url: new URL(`https://yesid.dev${prefix}/legal/${page.slug}`),
				} as Parameters<typeof load>[0],
				content,
			),
		).toThrow(expect.objectContaining({ status: 404 }));
	});

	it('surfaces an unknown SEO route instead of masking it as a CMS outage', () => {
		expect(() => callLoad('/unconfigured')).toThrow('Unknown route id');
	});
});
