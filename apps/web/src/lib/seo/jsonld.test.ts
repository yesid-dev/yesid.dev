import { describe, expect, it } from 'vitest';
import { SchemaOrgNodeSchema } from '@repo/shared/schemas/jsonld';
import { siteMeta } from '#lib/content/site-meta.ts';
import { catalog } from '#lib/catalog/index.ts';
import {
	BRAND_LOGO,
	PERSON_IMAGE,
	PERSON_ID,
	WEBSITE_ID,
	buildPersonNode,
	buildWebSiteNode,
	buildProfilePageNode,
	buildBreadcrumbListNode,
	buildCollectionPageNode,
	buildBlogPostingNode,
	buildServiceNode,
	buildCreativeWorkNode,
	buildProfessionalServiceNode,
} from './jsonld';
import { canonicalFor } from './site';
import type { BlogPost } from '#lib/types.ts';

describe('PERSON_ID / WEBSITE_ID constants', () => {
	it('PERSON_ID resolves against SITE_HOST with #person fragment', () => {
		expect(PERSON_ID).toBe('https://yesid.dev/#person');
	});

	it('WEBSITE_ID resolves against SITE_HOST with #website fragment', () => {
		expect(WEBSITE_ID).toBe('https://yesid.dev/#website');
	});
});

describe('buildPersonNode', () => {
	it('produces a Zod-parseable Person', () => {
		const node = buildPersonNode(siteMeta);
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('Person');
		expect(node['@id']).toBe(PERSON_ID);
	});

	it('maps owner.name verbatim', () => {
		const node = buildPersonNode(siteMeta);
		expect(node.name).toBe(siteMeta.owner.name);
	});

	it('uses the canonical transparent portrait as the Person image', () => {
		const node = buildPersonNode(siteMeta);
		expect(PERSON_IMAGE).toBe('https://yesid.dev/images/about/headshot.webp');
		expect(node.image).toBe(PERSON_IMAGE);
	});

	it('resolves jobTitle per locale', () => {
		expect(buildPersonNode(siteMeta).jobTitle).toBe(siteMeta.owner.jobTitle.en);
		expect(buildPersonNode(siteMeta, 'fr').jobTitle).toBe(siteMeta.owner.jobTitle.fr ?? siteMeta.owner.jobTitle.en);
	});

	it('includes GitHub and LinkedIn in sameAs when present', () => {
		const node = buildPersonNode(siteMeta);
		expect(node.sameAs).toContain(siteMeta.links.github);
		expect(node.sameAs).toContain(siteMeta.links.linkedin);
	});

	it('maps owner.address to PostalAddress', () => {
		const node = buildPersonNode(siteMeta);
		expect(node.address).toEqual({
			'@type': 'PostalAddress',
			addressLocality: siteMeta.owner.address.locality,
			addressRegion: siteMeta.owner.address.region,
			addressCountry: siteMeta.owner.address.country,
		});
	});

	it('emits knowsLanguage derived from the available locales', () => {
		const node = buildPersonNode(siteMeta);
		expect(node.knowsLanguage).toEqual(expect.arrayContaining(['en', 'fr', 'es']));
		expect(node.knowsLanguage).toHaveLength(3);
	});
});

describe('buildProfessionalServiceNode', () => {
	const brandAssets = import.meta.glob('/static/brand/*.png');

	it('emits knowsLanguage matching the available locales, same as the Person', () => {
		const business = buildProfessionalServiceNode(siteMeta);
		expect(() => SchemaOrgNodeSchema.parse(business)).not.toThrow();
		const person = buildPersonNode(siteMeta);
		expect(business.knowsLanguage).toEqual(expect.arrayContaining(['en', 'fr', 'es']));
		expect(business.knowsLanguage).toEqual(person.knowsLanguage);
	});

	it('publishes Canada and the cities served in person', () => {
		const business = buildProfessionalServiceNode(siteMeta);
		expect(business.areaServed).toContainEqual({ '@type': 'Country', name: 'Canada' });
		expect(business.areaServed).toContainEqual({ '@type': 'City', name: 'Gatineau' });
		expect(business.areaServed).toContainEqual({ '@type': 'City', name: 'Sherbrooke' });
	});

	it('links the business to its Google Business Profile and YouTube channel', () => {
		const business = buildProfessionalServiceNode(siteMeta);
		expect(business.sameAs).toContain('https://www.google.com/maps?cid=5599969099190130938');
		expect(business.sameAs).toContain('https://www.youtube.com/@yesid-dev');
	});

	it('links the person to the YouTube channel but not to the business listing', () => {
		const person = buildPersonNode(siteMeta);
		expect(person.sameAs).toContain('https://www.youtube.com/@yesid-dev');
		expect(person.sameAs).not.toContain('https://www.google.com/maps?cid=5599969099190130938');
	});

	it('emits the brand mark as an absolute, crawlable committed logo URL', () => {
		const business = buildProfessionalServiceNode(siteMeta);
		expect(business.logo).toBe(BRAND_LOGO);
		expect(BRAND_LOGO).toBe('https://yesid.dev/brand/mark-512.png');
		expect(() => new URL(BRAND_LOGO)).not.toThrow();
		expect(Object.keys(brandAssets)).toContain('/static/brand/mark-512.png');
		expect((buildPersonNode(siteMeta) as Record<string, unknown>).logo).toBeUndefined();
	});
});

describe('buildWebSiteNode', () => {
	it('produces a Zod-parseable WebSite referencing Person as publisher', () => {
		const node = buildWebSiteNode(siteMeta);
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('WebSite');
		expect(node['@id']).toBe(WEBSITE_ID);
		expect(node.publisher).toEqual({ '@id': PERSON_ID });
		expect(node.description).toBe(siteMeta.description.en);
	});
});

describe('buildProfilePageNode', () => {
	it('produces a Zod-parseable ProfilePage referencing Person', () => {
		const node = buildProfilePageNode('https://yesid.dev/about');
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('ProfilePage');
		expect(node['@id']).toBe('https://yesid.dev/about#profilepage');
		expect(node.mainEntity).toEqual({ '@id': PERSON_ID });
	});
});

describe('buildBreadcrumbListNode', () => {
	const items = [
		{ name: 'Home', url: 'https://yesid.dev' },
		{ name: 'Blog', url: 'https://yesid.dev/blog' },
		{ name: 'My Post', url: 'https://yesid.dev/blog/my-post' },
	];

	it('produces a Zod-parseable BreadcrumbList with 1-based positions', () => {
		const node = buildBreadcrumbListNode(items, 'https://yesid.dev/blog/my-post');
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('BreadcrumbList');
		expect(node['@id']).toBe('https://yesid.dev/blog/my-post#breadcrumb');
		expect(node.itemListElement).toHaveLength(3);
		expect(node.itemListElement.map((el) => el.position)).toEqual([1, 2, 3]);
		expect(node.itemListElement[2]!.name).toBe('My Post');
		expect(node.itemListElement[2]!.item).toBe('https://yesid.dev/blog/my-post');
	});
});

describe('buildCollectionPageNode', () => {
	it('produces a Zod-parseable CollectionPage', () => {
		const node = buildCollectionPageNode({
			name: 'Blog',
			description: 'Notes on digital infrastructure.',
			url: 'https://yesid.dev/blog',
		});
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('CollectionPage');
		expect(node['@id']).toBe('https://yesid.dev/blog#collectionpage');
		expect(node.name).toBe('Blog');
	});
});

describe('buildBlogPostingNode', () => {
	it('produces a Zod-parseable BlogPosting from a real post', () => {
		const posts = catalog.blog.all();
		if (posts.length === 0) return;
		const post = posts[0]!;
		const node = buildBlogPostingNode(post, 'en');
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node['@type']).toBe('BlogPosting');
		expect(node['@id']).toBe(canonicalFor(`/blog/${post.slug}`, post.lang));
		expect(node.inLanguage).toBe(post.lang);
		expect(node.author).toEqual({ '@id': PERSON_ID });
		expect(node.publisher).toEqual({ '@id': PERSON_ID });
		expect(node.datePublished).toBe(post.date);
	});

	it('@id keys on the post language, not the render locale', () => {
		const enPost = {
			translationKey: 'raw-sql-control',
			slug: 'raw-sql-control',
			title: 'Raw SQL Control',
			excerpt: 'Short listing excerpt.',
			date: '2026-04-14',
			lang: 'en',
			category: 'professional',
			tags: ['sql'],
			animation: 'draw',
			svg: 'code',
			url: '/blog/raw-sql-control',
			external: false,
		} satisfies BlogPost;
		expect(buildBlogPostingNode(enPost, 'fr')['@id']).toBe('https://yesid.dev/blog/raw-sql-control');
		const frPost = { ...enPost, slug: 'controle-sql', lang: 'fr' } satisfies BlogPost;
		expect(buildBlogPostingNode(frPost, 'en')['@id']).toBe('https://yesid.dev/fr/blog/controle-sql');
	});

	it('uses CMS-backed SEO fields for BlogPosting description, keywords, modified date, and image', () => {
		const post = {
			translationKey: 'raw-sql-control',
			slug: 'raw-sql-control',
			title: 'Raw SQL Control',
			excerpt: 'Short listing excerpt.',
			seoDescription:
				'Why raw SQL can beat ORM abstractions for PostgreSQL work when control, performance, and readable query behavior matter.',
			date: '2026-04-14',
			dateModified: '2026-04-20',
			lang: 'en',
			category: 'professional',
			tags: ['sql', 'postgresql'],
			animation: 'draw',
			svg: 'code',
			url: '/blog/raw-sql-control',
			external: false,
		} satisfies BlogPost;

		const node = buildBlogPostingNode(post, 'en', {
			imageUrl: 'https://cms.example.com/assets/11111111-1111-4111-8111-111111111111?key=og-1200',
		});
		expect(() => SchemaOrgNodeSchema.parse(node)).not.toThrow();
		expect(node.description).toBe(post.seoDescription);
		expect(node.dateModified).toBe('2026-04-20');
		expect(node.keywords).toEqual(['sql', 'postgresql']);
		expect(node.image).toBe('https://cms.example.com/assets/11111111-1111-4111-8111-111111111111?key=og-1200');
	});
});

describe('buildServiceNode', () => {
	it('produces a Zod-parseable Service with locale-aware @id and stable EN serviceType', () => {
		const services = catalog.services.available();
		if (services.length === 0) return;
		const service = services[0]!;
		const en = buildServiceNode(service, 'en');
		const fr = buildServiceNode(service, 'fr');
		const es = buildServiceNode(service, 'es');
		expect(() => SchemaOrgNodeSchema.parse(en)).not.toThrow();
		expect(en['@type']).toBe('Service');
		expect(en['@id']).toBe(`https://yesid.dev/services/${service.id}`);
		expect(fr['@id']).toBe(`https://yesid.dev/fr/services/${service.id}`);
		expect(en.provider).toEqual({ '@id': PERSON_ID });
		expect((en as Record<string, unknown>).availableLanguage).toBeUndefined();
		expect(es.serviceType).toBe(en.serviceType);
		expect(en.serviceType).toBe(en.name);
	});
});

describe('buildCreativeWorkNode', () => {
	const firstProject = () => {
		const [summary] = catalog.projects.available();
		return summary && catalog.projects.find(summary.slug);
	};

	it('produces a Zod-parseable CreativeWork with locale-aware @id and no dates', () => {
		const project = firstProject();
		if (!project) return;
		const en = buildCreativeWorkNode(project, 'en');
		const fr = buildCreativeWorkNode(project, 'fr');
		expect(() => SchemaOrgNodeSchema.parse(en)).not.toThrow();
		expect(en['@type']).toBe('CreativeWork');
		expect(en['@id']).toBe(`https://yesid.dev/projects/${project.slug}`);
		expect(fr['@id']).toBe(`https://yesid.dev/fr/projects/${project.slug}`);
		expect(en.author).toEqual({ '@id': PERSON_ID });
		expect(en.creator).toEqual({ '@id': PERSON_ID });
		expect(en.about).toEqual(project.stack);
		expect((en as Record<string, unknown>).datePublished).toBeUndefined();
		expect((en as Record<string, unknown>).dateModified).toBeUndefined();
	});
});
