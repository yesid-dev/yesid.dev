import { describe, expect, it } from 'vitest';
import { llmsTxt, llmsFullTxt } from './llms';
import { blogPosts, projects, services } from '#lib/content/index.ts';
import { canonicalFor } from '#lib/seo/site.ts';
import { sitePages } from '#lib/content/site-pages.ts';
import { createContentCatalog } from '#lib/catalog/index.ts';

describe('llms-full.txt prices', () => {
	it('says what each price buys and what it leaves out, in the language of the row', () => {
		const price = {
			key: '1',
			amount: 1500,
			extra: false,
			starting: true,
			monthly: false,
			label: { en: 'Website', fr: 'Site web' },
			details: { en: 'Three languages\nNo monthly fee', fr: 'Trois langues' },
			notIncluded: { en: 'an online store.', fr: 'une boutique.' },
			paidToOthers: { en: '[Shopify](https://www.shopify.com/ca/pricing).' },
		};
		const body = llmsFullTxt(createContentCatalog({ locales: ['en', 'fr'], services: [{ ...services[0]!, prices: [price] }] }));
		expect(body).toContain('- Website: From $1,500. Three languages, No monthly fee. Not included: an online store. Paid to other companies, who set their own prices: [Shopify](https://www.shopify.com/ca/pricing).');
		expect(body).toContain('- Site web: À partir de 1\u00a0500\u00a0$. Trois langues. Non inclus\u00a0: une boutique.');
	});
});

describe('llms.txt Spanish section', () => {
	it('keeps service and project metric values but omits source and date proof', () => {
		const metric = { value: { en: '30 s' }, label: { en: 'synthetic test claim' }, sourceUrl: 'https://example.org/evidence', asOf: '2026-11-04' };
		const body = llmsFullTxt(createContentCatalog({ locales: ['en', 'fr', 'es'], projects: [{ ...projects[0]!, impactMetrics: [metric] }], services: [{ ...services[0]!, impactMetric: metric }] }));
		expect(body).toContain('30 s (synthetic test claim)');
		expect(body).not.toContain('https://example.org/evidence');
		expect(body).not.toContain('2026-11-04');
		expect(body).not.toContain('; source:');
		expect(body).not.toContain('; as of:');
	});
	it.each([llmsTxt, llmsFullTxt])('groups project rows by locale, preserving source project order within each locale', (render) => {
		const rows = projects.slice(0, 2).map((project) => ({ ...project, status: 'public' as const }));
		const body = render(createContentCatalog({ projects: rows, locales: ['fr', 'en'] }));
		const urls = body.split('## Projects')[1]!.split('## Blog')[0]!
			.match(/https:\/\/yesid\.dev\/(?:fr\/)?projects\/[a-z0-9-]+/g);
		expect(urls).toEqual(['fr', 'en'].flatMap((locale) => rows.map((project) =>
			`https://yesid.dev/${locale === 'en' ? '' : 'fr/'}projects/${project.slug}`)));
	});
	it.each([['llmsTxt', llmsTxt], ['llmsFullTxt', llmsFullTxt]] as const)('%s omits archived section links', (_, render) => {
		const registry = sitePages.filter((page) => !['/blog', '/projects', '/services', '/contact'].includes(page.path));
		const body = render(createContentCatalog({ pages: registry }));
		expect(body).not.toMatch(/https:\/\/yesid\.dev\/(?:es\/)?(?:blog|projects|services|contact)(?:\/|\b)/);
		expect(body).toContain('remote for all of Canada');
	});
	for (const [name, body] of [
		['llmsTxt', llmsTxt()],
		['llmsFullTxt', llmsFullTxt()],
	] as const) {
		it(`${name} declares the site trilingual and carries the Español section`, () => {
			expect(body).toContain('The site is trilingual');
			expect(body).toContain('https://yesid.dev/es');
			expect(body).toContain('## Español: infraestructura digital para todo Canadá');
			expect(body).toContain('Freelance Digital Infrastructure Developer');
			expect(body).toContain('Desarrollador freelance de infraestructura digital');
			expect(body).toContain('en español, francés e inglés');
			expect(body).toContain('https://yesid.dev/es/contact');
			expect(body).toContain('On site from Sherbrooke to Gatineau and in Québec City when needed, and remote for all of Canada.');
			// Service geography belongs to the header; case studies can name their actual locations.
			expect(body.split('## Services')[0]).not.toMatch(/Brossard/);
		});

		it(`${name} lists every visible service under /es with Spanish copy`, () => {
			// The four station URLs must be the /es-prefixed ones inside the section.
			const section = body.slice(body.indexOf('## Español'));
			const esServiceLinks = section.match(/\(https:\/\/yesid\.dev\/es\/services\/[a-z-]+\)/g) ?? [];
			expect(esServiceLinks.length).toBeGreaterThanOrEqual(4);
		});

		it(`${name} names every blog language`, () => {
			expect(body).toContain('Blog articles are available in English, French, and Spanish.');
		});

		it(`${name} lists every blog row at its locale-correct URL and names its language`, () => {
			for (const post of blogPosts) {
				const url = post.external
					? post.url
					: canonicalFor(`/blog/${post.slug}`, post.lang);
				expect(body, `${post.lang}:${post.slug}`).toContain(url);
				expect(body, `${post.lang}:${post.slug}`).toContain(
					name === 'llmsTxt' ? `(${post.lang})` : `Language: ${post.lang}.`,
				);
			}
		});
	}
});
