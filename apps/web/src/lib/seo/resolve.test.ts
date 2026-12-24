import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/public', () => ({
	PUBLIC_DIRECTUS_URL: 'https://cms.yesid.dev',
}));

import { catalog, createContentCatalog } from '#lib/catalog/index.ts';
import { routeSeoOverrides } from '#lib/content/route-seo.ts';
import { siteMeta } from '#lib/content/site-meta.ts';
import { sitePages } from '#lib/content/site-pages.ts';
import { STATIC_SITE_SEO_DEFAULTS } from '#lib/content/site-seo-defaults.ts';
import type { Locale, SiteMeta, SiteSeoDefaults } from '#lib/types.ts';
import {
	appendBrandPerLocale,
	codeRouteSeoDefaults,
	composePageSeo,
	errorSeoFallback,
	errorTitleBody,
	resolvePageSeo,
} from './resolve';
import { seoHeadProps } from './site';

const overrideByPath = new Map(routeSeoOverrides.map((entry) => [entry.path, entry]));
const locales = ['en', 'fr', 'es'] as const;
const longTitle = {
	en: 'Reliable digital infrastructure for multilingual teams with many services and carefully reviewed releases',
	fr: 'Une infrastructure numérique fiable pour les équipes multilingues et leurs nombreux services et publications',
	es: 'Infraestructura digital fiable para equipos multilingües con muchos servicios y publicaciones revisadas',
};

describe('resolvePageSeo', () => {
	it('resolves a static route by id', () => {
		const seo = resolvePageSeo('/about', 'en');
		expect(seo.title.en).toBe(`${overrideByPath.get('/about')!.title!.en} | ${siteMeta.name}`);
		expect(seo.canonical).toBe('https://yesid.dev/about');
	});

	it('uses CMS route_seo overrides for static route descriptions', () => {
		const servicesOverride = overrideByPath.get('/services');
		expect(servicesOverride?.description?.en).toBeTruthy();
		const seo = resolvePageSeo('/services', 'en');
		expect(seo.description.en).toBe(servicesOverride?.description?.en);
	});

	it('returns a Zod-validated object (ogType default fills in)', () => {
		const seo = resolvePageSeo('/', 'en');
		expect(seo.ogType).toBe('website');
		expect(seo.noIndex).toBe(false);
	});

	it('resolves dynamic blog, project, and service routes', () => {
		const firstPost = catalog.blog.all().find((post) => post.lang === 'en');
		if (firstPost) {
			const seo = resolvePageSeo('/blog/[slug]', firstPost.lang, { slug: firstPost.slug });
			expect(seo.title.en).toContain('yesid.');
			expect(seo.canonical).toBe(`https://yesid.dev/blog/${firstPost.slug}`);
			expect(seo.ogType).toBe('article');
		}
		const [firstProject] = catalog.projects.available();
		if (firstProject) {
			const seo = resolvePageSeo('/projects/[slug]', 'en', { slug: firstProject.slug });
			expect(seo.canonical).toBe(`https://yesid.dev/projects/${firstProject.slug}`);
			expect(seo.ogType).toBe('article');
		}
		const [firstService] = catalog.services.available();
		if (firstService) {
			const seo = resolvePageSeo('/services/[id]', 'en', { id: firstService.id });
			expect(seo.canonical).toBe(`https://yesid.dev/services/${firstService.id}`);
		}
	});

	it('throws on an unknown route id or unknown slug', () => {
		expect(() => resolvePageSeo('/definitely-not-a-route', 'en')).toThrow(/Unknown route id/);
		expect(() => resolvePageSeo('/blog/[slug]', 'en', { slug: 'not-a-real-post' })).toThrow(/No available post/);
	});

	it('returns 404 entry with noIndex: true and no jsonLd', () => {
		const seo = resolvePageSeo('/__error', 'en');
		expect(seo.noIndex).toBe(true);
		expect(seo.title.en).toBe("This page isn't available | yesid.");
		expect(seo.jsonLd === undefined || seo.jsonLd.length === 0).toBe(true);
	});

	it('publishes owner phone only as JSON-LD telephone', () => {
		const { jsonLd = [], ...pageSeo } = resolvePageSeo('/', 'en', {}, { ownerPhone: '+12025550100' });
		expect(jsonLd.flatMap((node) => ('telephone' in node ? [node.telephone] : []))).toEqual([
			'+12025550100',
			'+12025550100',
		]);
		expect(JSON.stringify(pageSeo)).not.toContain('2025550100');
		expect(JSON.stringify(catalog.meta.site())).not.toContain('2025550100');
	});

	it('canonicalizes locales and uses site_pages breadcrumbs', () => {
		const frSeo = resolvePageSeo('/about', 'fr');
		expect(frSeo.canonical).toBe('https://yesid.dev/fr/about');
		expect(JSON.stringify(frSeo.jsonLd ?? [])).toContain(sitePages.find((page) => page.path === '/')!.title.fr!);

		const enSeo = resolvePageSeo('/about', 'en');
		expect(enSeo.canonical).toBe('https://yesid.dev/about');
		expect(JSON.stringify(enSeo.jsonLd ?? [])).toContain(sitePages.find((page) => page.path === '/')!.title.en);
	});
});

describe('resolvePageSeo JSON-LD per-route coverage', () => {
	function typesFor(routeId: string, params?: Record<string, string>): string[] {
		const seo = resolvePageSeo(routeId, 'en', params);
		return (seo.jsonLd ?? []).map((n) => n['@type']);
	}

	it('emits expected structured data types across all site pages', () => {
		expect(typesFor('/')).toEqual(['Person', 'ProfessionalService', 'WebSite', 'ProfilePage']);
		expect(typesFor('/about')).toEqual(['Person', 'ProfilePage', 'BreadcrumbList']);
		expect(typesFor('/contact')).toEqual(['BreadcrumbList']);
		expect(typesFor('/services')).toEqual(['CollectionPage', 'BreadcrumbList']);
		expect(typesFor('/projects')).toEqual(['CollectionPage', 'BreadcrumbList']);
		expect(typesFor('/blog')).toEqual(['CollectionPage', 'BreadcrumbList']);

		const servicesOverride = overrideByPath.get('/services');
		const servicesSeo = resolvePageSeo('/services', 'en');
		expect(servicesSeo.jsonLd?.find((node) => node['@type'] === 'CollectionPage')?.description).toBe(
			servicesOverride?.description?.en,
		);

		const [service] = catalog.services.available();
		if (service) expect(typesFor('/services/[id]', { id: service.id })).toEqual(['Service', 'BreadcrumbList']);
		const [project] = catalog.projects.available();
		if (project) expect(typesFor('/projects/[slug]', { slug: project.slug })).toEqual(['CreativeWork', 'BreadcrumbList']);
		const post = catalog.blog.all().find((candidate) => candidate.lang === 'en');
		if (post) expect(typesFor('/blog/[slug]', { slug: post.slug })).toEqual(['BlogPosting', 'BreadcrumbList']);

		const personalSeo = resolvePageSeo('/blog/personal', 'en');
		expect((personalSeo.jsonLd ?? []).map((n) => n['@type'])).toEqual(['CollectionPage', 'BreadcrumbList']);
		const breadcrumb = personalSeo.jsonLd?.find((n) => n['@type'] === 'BreadcrumbList');
		if (breadcrumb && breadcrumb['@type'] === 'BreadcrumbList') {
			expect(breadcrumb.itemListElement).toHaveLength(3);
			expect(breadcrumb.itemListElement[1]!.name).toBe(sitePages.find((page) => page.path === '/blog')!.title.en);
			expect(breadcrumb.itemListElement[2]!.name).toBe(
				sitePages.find((page) => page.path === '/blog/personal')!.title.en,
			);
		}
	});
});

describe('composePageSeo across static routes', () => {
	const STATIC_ROUTE_IDS = ['/', '/about', '/contact', '/services', '/projects', '/blog', '/blog/personal'] as const;

	for (const routeId of STATIC_ROUTE_IDS) {
		it(`composes ${routeId} defaults and jsonLd`, () => {
			const codeDefaults = codeRouteSeoDefaults[routeId]!;
			expect(codeDefaults).toBeDefined();
			const composed = composePageSeo({
				routeId,
				locale: 'en' as Locale,
				siteMeta,
				siteSeoDefaults: STATIC_SITE_SEO_DEFAULTS,
				routeOverride: undefined,
				codeDefaults,
			});
			expect(composed.title.en.length).toBeGreaterThan(0);
			if (codeDefaults.composedTitleStrategy === 'verbatim') {
				expect(composed.title.en).toBe(codeDefaults.fallbackTitle.en);
			} else {
				expect(composed.title.en).toContain(` | ${siteMeta.name}`);
			}
			expect(composed.description.en).toBe(STATIC_SITE_SEO_DEFAULTS.defaultDescription.en);
			expect(composed.ogType).toBe(codeDefaults.ogType);
			expect(composed.noIndex).toBe(codeDefaults.noIndex);
			expect(composed.jsonLd!.length).toBeGreaterThan(0);
		});
	}

	it('applies routeOverride description and ogImage UUID', () => {
		const testUuid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
		const composed = composePageSeo({
			routeId: '/services',
			locale: 'en',
			siteMeta,
			siteSeoDefaults: STATIC_SITE_SEO_DEFAULTS,
			routeOverride: {
				path: '/services',
				ogImage: testUuid,
				title: { en: 'Overridden Title' },
				description: { en: 'Overridden description from route_seo' },
			},
			codeDefaults: codeRouteSeoDefaults['/services']!,
		});
		expect(composed.description.en).toBe('Overridden description from route_seo');
		expect(composed.ogImage?.url).toContain(testUuid);
		expect(composed.ogImage?.width).toBe(1200);
		expect(composed.ogImage?.height).toBe(630);
	});
});

describe('errorSeoFallback boundary', () => {
	const metaFixture = {
		name: 'yesid.',
		tagline: { en: 'Digital systems that do their job.' },
		description: { en: 'Independent digital practice.' },
		links: { email: 'contact@yesid.dev', github: 'https://github.com/mgkdante' },
		owner: {
			name: 'Yesid Otalora',
			jobTitle: { en: 'Freelance Digital Infrastructure Developer' },
			knowsAbout: ['PostgreSQL', 'SvelteKit'],
			address: { locality: 'Montreal', region: 'QC', country: 'CA' },
		},
	} satisfies SiteMeta;

	const defaultsFixture = {
		defaultOgImage: null,
		themeColor: '#141414',
		defaultDescription: { en: 'Fallback description.' },
	} satisfies SiteSeoDefaults;

	it('preserves the error SEO contract and resolves status row tab titles', () => {
		expect(errorSeoFallback({ locale: 'fr', siteMeta: metaFixture, siteSeoDefaults: defaultsFixture })).toEqual({
			title: { en: 'Not Found | yesid.' },
			description: { en: 'Fallback description.' },
			canonical: 'https://yesid.dev',
			ogType: 'website',
			noIndex: true,
		});
		const rows = { 0: { browserTitle: { en: 'Lost' } }, 404: { browserTitle: { en: 'Missing' } }, 500: {} };
		expect(errorTitleBody(rows, 404)).toEqual({ en: 'Missing' });
		expect(errorTitleBody(rows, 500)).toEqual({ en: 'Lost' });
		expect(errorTitleBody(rows, 503)).toEqual({ en: 'Lost' });
		expect(errorTitleBody({ 404: {} }, 404)).toEqual({ en: 'Not Found' });
		expect(
			errorSeoFallback({
				locale: 'fr',
				siteMeta: metaFixture,
				siteSeoDefaults: defaultsFixture,
				titleBody: { en: 'Lost', fr: 'Perdu' },
			}).title,
		).toEqual({ en: 'Lost | yesid.', fr: 'Perdu | yesid.' });
	});
});

describe('page SEO policy through resolvePageSeo', () => {
	it.each(locales)('fits static and home titles without mutating authored copy in %s', (locale) => {
		for (const route of ['/', '/contact']) {
			const title =
				route === '/'
					? Object.fromEntries(locales.map((lang) => [lang, `yesid. | ${longTitle[lang]}`]))
					: longTitle;
			const override = {
				path: route,
				title: { en: title.en!, fr: title.fr!, es: title.es! },
				description: null,
				ogImage: null,
			};
			const content = { ...catalog, meta: { ...catalog.meta, routeOverrides: () => [override] } };
			const original = structuredClone(override);
			const seo = resolvePageSeo(route, locale, {}, { catalog: content });
			for (const lang of locales) {
				expect(seo.title[lang]!.length).toBeLessThanOrEqual(70);
				expect(seo.title[lang]).toContain('…');
				if (route !== '/') expect(seo.title[lang]).toMatch(/ \| yesid\.$/);
				else expect(seo.title[lang]).toMatch(/^yesid\. \| /);
			}
			expect(override).toEqual(original);
		}
	});

	it.each(locales)('fits service and legal titles before schema validation in %s', (locale) => {
		const service = { ...catalog.services.available()[0]!, title: longTitle };
		const legal = { ...catalog.legal.all()[0]!, title: longTitle };
		const content = createContentCatalog({ services: [service], legalPages: [legal] });
		for (const [route, params] of [
			['/services/[id]', { id: service.id }],
			['/legal/[slug]', { slug: legal.slug }],
		] as const) {
			const seo = resolvePageSeo(route, locale, params, { catalog: content });
			for (const lang of locales) {
				expect(seo.title[lang]!.length).toBeLessThanOrEqual(70);
				expect(seo.title[lang]).toMatch(/… \| yesid\.$/);
			}
		}
	});

	it.each(locales)('uses one alt format for explicit and fallback share images in %s', (locale) => {
		const service = catalog.services.available(locale)[0]!;
		const project = catalog.projects.available(locale)[0]!;
		const post = catalog.blog.all().find((row) => row.lang === locale)!;
		const legal = catalog.legal.all()[0]!;
		for (const [route, params] of [
			['/', {}],
			['/about', {}],
			['/blog', {}],
			['/blog/personal', {}],
			['/services/[id]', { id: service.id }],
			['/projects/[slug]', { slug: project.slug }],
			['/blog/[slug]', { slug: post.slug }],
			['/legal/[slug]', { slug: legal.slug }],
		] as const) {
			const seo = resolvePageSeo(route, locale, params);
			const alt = seoHeadProps(seo, locale).image!.alt!;
			expect(alt, route).toMatch(/^.+ \| yesid\.$/);
			expect(alt, route).not.toMatch(/^yesid\. [|·]/);
			expect(alt, route).not.toContain(' | yesid. | yesid.');
		}
	});

	it('normalizes explicit static image alt and prefers fitting blog title over overlong SEO title', () => {
		const content = {
			...catalog,
			meta: {
				...catalog.meta,
				routeOverrides: () => [
					{ path: '/contact', title: longTitle, description: null, ogImage: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' },
				],
			},
		};
		const contactSeo = resolvePageSeo('/contact', 'en', {}, { catalog: content });
		expect(contactSeo.ogImage?.alt).toEqual(
			Object.fromEntries(locales.map((lang) => [lang, `${longTitle[lang]} | yesid.`])),
		);

		const post = { ...catalog.blog.all()[0]!, title: 'Short article title', seoTitle: longTitle.en };
		const postSeo = resolvePageSeo('/blog/[slug]', post.lang, { slug: post.slug }, { catalog: createContentCatalog({ posts: [post] }) });
		expect(postSeo.title.en).toBe('Short article title | yesid.');
	});

	it('preserves 70-character titles and clips only after the limit', () => {
		expect(appendBrandPerLocale({ en: 'About', fr: 'À propos' }, 'yesid.')).toEqual({
			en: 'About | yesid.',
			fr: 'À propos | yesid.',
		});
		const suffix = ' | yesid.';
		const body = 'x'.repeat(70 - suffix.length);
		expect(appendBrandPerLocale({ en: body }, 'yesid.')).toEqual({ en: body + suffix });
		const clipped = appendBrandPerLocale({ en: body + 'x' }, 'yesid.');
		expect(clipped.en).toBe('x'.repeat(body.length - 1) + '…' + suffix);
		expect(clipped.fr).toBeUndefined();
	});
});
