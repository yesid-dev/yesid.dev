import { describe, it, expect } from 'vitest';
import { sitePages } from '#lib/content/site-pages.ts';
import { projects } from '#lib/content/projects.ts';
import { services } from '#lib/content/services.ts';
import { catalog, createContentCatalog } from '#lib/catalog/index.ts';
import { blogPosts } from '#lib/content/blog.ts';
import type { Service } from '#lib/types.ts';

describe('ContentCatalog contract', () => {
	describe('projects', () => {
		it('find() returns undefined for unknown slug', () => {
			expect(catalog.projects.find('__nonexistent__')).toBeUndefined();
			expect(catalog.projects.find('')).toBeUndefined();
		});

		it('find() returns a project for a real slug', () => {
			const first = projects[0];
			const found = catalog.projects.find(first.slug);
			expect(found).toBeDefined();
			expect(found?.slug).toBe(first.slug);
		});

		it('featured() returns a subset of all projects', () => {
			expect(catalog.projects.featured().length).toBeLessThanOrEqual(projects.length);
		});

		it('available() excludes private projects and includes public and wip projects', () => {
			const available = catalog.projects.available();
			expect(available.length).toBeLessThanOrEqual(projects.length);
			available.forEach((project) => {
				expect(project.status).not.toBe('private');
			});
			expect(available.some((project) => project.status === 'public')).toBe(true);
			projects
				.filter((project) => project.status === 'wip')
				.forEach((project) => {
					expect(available.some((candidate) => candidate.slug === project.slug)).toBe(true);
				});
		});

		it('byService() returns an empty array for an unknown service ID', () => {
			expect(catalog.projects.byService('nonexistent')).toEqual([]);
		});

		it('transit-data-pipeline exposes its locations, environment, and impact metrics', () => {
			const project = catalog.projects.find('transit-data-pipeline');
			expect(project?.location).toBe('Montréal / Ottawa');
			expect(project?.environment).toBe('production');
			expect(project?.version).toBeUndefined();
			expect(project?.impactMetrics?.length).toBeGreaterThan(0);
			for (const metric of project!.impactMetrics!) {
				expect(metric.value.en).toMatch(/\S/);
				expect(metric.label.en).toMatch(/\S/);
			}
		});

		it('projects without optional deployment fields still work', () => {
			const source = projects.find(
				(p) => !p.location && !p.environment && !p.version && p.impactMetrics?.length,
			);
			expect(source, 'Expected a project with impact metrics and no optional deployment fields').toBeDefined();
			const project = catalog.projects.find(source!.slug);
			expect(project).toBeDefined();
			expect(project?.location).toBeUndefined();
			expect(project?.environment).toBeUndefined();
			expect(project?.version).toBeUndefined();
			expect(project?.impactMetrics).toEqual(source!.impactMetrics);
		});
	});

	describe('services', () => {
		it('skips a hidden station in both directions and never offers adjacency for it', () => {
			const rows = [0, 1, 2].map((station) => ({
				...services[0],
				id: `fixture-${station}`,
				station,
				visible: station !== 1,
			}));
			const content = createContentCatalog({ services: rows });
			expect(content.services.adjacent('fixture-0').next?.id).toBe('fixture-2');
			expect(content.services.adjacent('fixture-2').prev?.id).toBe('fixture-0');
			expect(content.services.adjacent('fixture-1')).toEqual({});
		});

		it('finds an entity only where it is available', () => {
			const rows = [{ ...services[0], id: 'hidden', visible: false }, { ...services[0], id: 'shown', visible: true }];
			const statuses = (['public', 'wip', 'private'] as const).map((status) => ({ ...projects[0], slug: status, status }));
			const content = createContentCatalog({ services: rows, projects: statuses, locales: ['en'] });
			expect(content.services.find('shown')?.id).toBe('shown');
			expect(content.services.find('hidden')).toBeUndefined();
			expect(content.services.find('shown', 'fr')).toBeUndefined();
			expect(content.projects.find('wip')?.slug).toBe('wip');
			expect(content.projects.find('private')).toBeUndefined();
			expect(createContentCatalog({ projects: statuses, pages: [] }).projects.find('public')).toBeUndefined();
		});

		it('resolves find(), available(), and adjacent() synchronously', () => {
			expect(catalog.services.find('__nonexistent__')).toBeUndefined();
			const available = catalog.services.available();
			expect(available.length).toBeLessThanOrEqual(services.length);
			expect(catalog.services.find(available[0].id)?.id).toBe(available[0].id);

			const middle = available[Math.floor(available.length / 2)];
			expect(catalog.services.adjacent(middle.id)).toHaveProperty('prev');
			expect(catalog.services.adjacent(middle.id)).toHaveProperty('next');
			expect(catalog.services.adjacent(available[0].id).prev).toBeUndefined();
			expect(catalog.services.adjacent(available.at(-1)!.id).next).toBeUndefined();
		});

		it('resolves committed service SVGs synchronously from the build-time glob', () => {
			const sample: Service[] = [
				{ ...services[0], id: 'database-engineering', svg: 'service-database.svg' },
				{ ...services[0], id: 'data-pipeline', svg: 'service-pipeline.svg' },
				{ ...services[0], id: 'analytics-reporting', svg: 'service-reporting.svg' },
				{ ...services[0], id: 'web-development', svg: 'service-web.svg' },
				{ ...services[0], id: 'missing-art', svg: 'not-in-the-repo.svg' },
				{ ...services[0], id: 'no-art', svg: '' },
			];
			const contents = catalog.services.svgContents(sample);
			expect(contents['database-engineering']).toContain('<svg');
			expect(contents['data-pipeline']).toContain('<svg');
			expect(contents['analytics-reporting']).toContain('<svg');
			expect(contents['web-development']).toContain('<svg');
			expect(contents['missing-art']).toBe('');
			expect(contents['no-art']).toBeUndefined();
		});
	});

	describe('legal', () => {
		it('finds a page only when it is published and its language is on', () => {
			const pages = sitePages.filter((page) => page.path !== '/legal/privacy');
			expect(createContentCatalog({ pages }).legal.find('privacy')).toBeUndefined();
			expect(createContentCatalog({ pages }).legal.find('terms')?.slug).toBe('terms');
			const english = createContentCatalog({ locales: ['en'] });
			expect(english.legal.find('privacy', 'en')?.slug).toBe('privacy');
			expect(english.legal.find('privacy', 'fr')).toBeUndefined();
		});
	});

	describe('blog', () => {
		it('filters unavailable locales and unpublished paths from all and category listings', () => {
			const posts = [
				{ ...blogPosts[0], slug: 'visible', lang: 'en' as const },
				{ ...blogPosts[0], slug: 'unavailable-locale', lang: 'fr' as const },
				{ ...blogPosts[0], slug: 'unpublished', lang: 'en' as const },
			];
			const pages = ['visible', 'unavailable-locale'].map((slug) => ({
				path: `/blog/${slug}`,
				type: 'freeform' as const,
				title: { en: slug },
			}));
			const content = createContentCatalog({ posts, pages, locales: ['en'] });
			expect(content.blog.all().map((post) => post.slug)).toEqual(['visible']);
			expect(content.blog.byCategory(posts[0].category).map((post) => post.slug)).toEqual(['visible']);
		});

		it('all(), byCategory(), and find() resolve synchronously', () => {
			const all = catalog.blog.all();
			expect(all.length).toBeGreaterThan(0);
			expect(Array.isArray(catalog.blog.byCategory('professional'))).toBe(true);
			expect(Array.isArray(catalog.blog.byCategory('personal'))).toBe(true);
			expect(catalog.blog.find('__nonexistent__')).toBeUndefined();
			expect(catalog.blog.find(all[0].slug)?.slug).toBe(all[0].slug);
		});
	});

	describe('metadata and content', () => {
		it('exposes site metadata and static page content', () => {
			const site = catalog.meta.site();
			expect(site).toHaveProperty('name');
			expect(site).toHaveProperty('tagline');
			expect(site).toHaveProperty('description');
			expect(site).toHaveProperty('links');
			expect(catalog.content.hero()).toBeDefined();
			expect(catalog.content.initialHeroData()).toMatchObject({
				metrics: expect.any(Array),
				queryRows: expect.any(Array),
				queryTime: expect.any(Number),
			});
			expect(catalog.content.errorPage(404)).toBeDefined();
			expect(catalog.content.aboutPage()).toBeDefined();
			expect(catalog.content.contactPage()).toBeDefined();
		});
	});
});
