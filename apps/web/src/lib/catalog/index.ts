import type { ErrorPageContent } from '@repo/shared/types';
import { aboutPageContent } from '#lib/content/about-page.ts';
import { blogBodies } from '#lib/content/blog-bodies.ts';
import { blogPageContent } from '#lib/content/blog-page.ts';
import { blogPosts } from '#lib/content/blog.ts';
import { contactContent } from '#lib/content/contact-page.ts';
import { errorPagesById } from '#lib/content/error-pages.ts';
import { legalPages } from '#lib/content/legal-pages.ts';
import { errorPageContent, footerLinks, menuItems, navLinks } from '#lib/content/nav.ts';
import { projectsPageContent } from '#lib/content/projects-page.ts';
import { projects } from '#lib/content/projects.ts';
import { routeSeoOverrides } from '#lib/content/route-seo.ts';
import { services } from '#lib/content/services.ts';
import {
	aboutContent,
	closerContent,
	heroAnimContent,
	heroContent,
	manifestoContent,
	proofReelContent,
	servicesGridContent,
} from '#lib/content/site-content.ts';
import { siteMeta } from '#lib/content/site-meta.ts';
import { sitePages } from '#lib/content/site-pages.ts';
import { STATIC_SITE_SEO_DEFAULTS } from '#lib/content/site-seo-defaults.ts';
import { INITIAL_HERO_DATA } from '#lib/live/hero-data.ts';
import type { BlogCategory, BlogPost, BlockEditorDoc, LegalPage, Locale, Project, ProjectSummary, Service } from '#lib/types.ts';
import { AVAILABLE_LOCALES } from '#lib/utils/locale.ts';
import { orderServices } from '#lib/utils/station.ts';
import metroSvg from '../../../static/images/montreal-metro.svg?raw';
import {
	isEntityAvailable,
	isLocaleAvailable,
	isPathPublished,
	type AvailabilityContext,
	type ContentEntity,
} from './availability';

export interface CatalogSource extends AvailabilityContext {
	bodies?: Readonly<Record<string, BlockEditorDoc>>;
	legalPages?: readonly LegalPage[];
	errorPages?: Readonly<Record<number, ErrorPageContent>>;
}

const blogSvgFiles = import.meta.glob('/src/lib/assets/blog-icons/*.svg', {
	query: '?raw',
	import: 'default',
	eager: true,
}) as Record<string, string>;
const blogSvgByName = new Map(
	Object.entries(blogSvgFiles).map(([path, svg]) => [path.split('/').pop()!.replace(/\.svg$/, ''), svg]),
);
const blogSvgContent = (post: BlogPost): string =>
	blogSvgByName.get(post.svg) ?? blogSvgByName.get(post.svg.replace(/^(?:pro|personal)-/, '')) ?? '';

const serviceSvgFiles = import.meta.glob('/static/svg/services/*.svg', {
	query: '?raw',
	import: 'default',
	eager: true,
}) as Record<string, string>;
const serviceSvgByName = new Map(
	Object.entries(serviceSvgFiles).map(([path, svg]) => [path.split('/').pop()!, svg]),
);
const serviceSvgContents = (rows: readonly Service[]): Record<string, string> =>
	Object.fromEntries(
		rows.flatMap((service) => (service.svg ? [[service.id, serviceSvgByName.get(service.svg) ?? '']] : [])),
	);

function toProjectSummary(project: Project): ProjectSummary {
	const { description: _description, sections: _sections, ...summary } = project;
	return summary;
}

/**
 * The one source of content for pages, prerender entries, the sitemap, share cards and llms text.
 * Every lookup and list returns available entities only, so a caller never checks availability.
 * Generated content is validated before export. Project summaries are projected once at catalog creation.
 */
export function createContentCatalog(source: CatalogSource = {}) {
	const projectRows = source.projects ?? projects;
	const serviceRows = source.services ?? services;
	const posts = source.posts ?? blogPosts;
	const bodies = source.bodies ?? blogBodies;
	const legal = source.legalPages ?? legalPages;
	const errors = source.errorPages ?? errorPagesById;
	const context = { pages: source.pages ?? sitePages, locales: source.locales ?? AVAILABLE_LOCALES };
	const available = (entity: ContentEntity, locale: Locale = 'en') => isEntityAvailable(entity, locale, context);
	const projectSummaries = new Map(
		projectRows.map((project) => [project.slug, toProjectSummary(project)] as const),
	);
	const availableProjects = (locale: Locale) =>
		projectRows.filter((project) => available({ kind: 'project', entity: project }, locale));
	const availableServices = (locale: Locale) =>
		serviceRows.filter((service) => available({ kind: 'service', entity: service }, locale));
	const availablePosts = () => posts.filter((post) => available({ kind: 'post', entity: post }, post.lang));
	const availableLegal = () => legal.filter((page) => isPathPublished(`/legal/${page.slug}`, context.pages));
	const summaries = (rows: readonly Project[]) => rows.map((project) => projectSummaries.get(project.slug)!);

	return {
		locales: context.locales,
		isPathPublished: (path: string) => isPathPublished(path, context.pages),
		isLocaleAvailable: (locale: string) => isLocaleAvailable(locale, context.locales),
		projects: {
			find: (slug: string, locale: Locale = 'en') => availableProjects(locale).find((project) => project.slug === slug),
			available: (locale: Locale = 'en') => summaries(availableProjects(locale)),
			featured: (locale: Locale = 'en') => summaries(availableProjects(locale).filter((project) => project.featured)),
			byService: (id: string, locale: Locale = 'en') =>
				summaries(availableProjects(locale).filter((project) => project.relatedServices.includes(id))),
		},
		services: {
			find: (id: string, locale: Locale = 'en') => availableServices(locale).find((service) => service.id === id),
			available: (locale: Locale = 'en') => availableServices(locale),
			adjacent: (id: string, locale: Locale = 'en') => {
				const rows = orderServices(availableServices(locale));
				const index = rows.findIndex((service) => service.id === id);
				return index < 0 ? {} : { prev: rows[index - 1], next: rows[index + 1] };
			},
			svgContents: serviceSvgContents,
		},
		blog: {
			all: availablePosts,
			/** Without a locale, the post in its own language. */
			find: (slug: string, locale?: Locale) =>
				availablePosts().find((post) => post.slug === slug && (!locale || post.lang === locale)),
			bodyBySlug: (slug: string) => bodies[slug] ?? null,
			byCategory: (category: BlogCategory) =>
				availablePosts()
					.filter((post) => post.category === category)
					.sort((a, b) => b.date.localeCompare(a.date)),
			svgContent: blogSvgContent,
			svgContentsForPosts: (rows: readonly BlogPost[]) =>
				Object.fromEntries(rows.map((post) => [post.slug, blogSvgContent(post)])),
		},
		legal: {
			all: availableLegal,
			find: (slug: string, locale: Locale = 'en') =>
				isLocaleAvailable(locale, context.locales) ? availableLegal().find((page) => page.slug === slug) : undefined,
		},
		meta: {
			site: () => siteMeta,
			siteSeoDefaults: () => STATIC_SITE_SEO_DEFAULTS,
			routeOverrides: () => routeSeoOverrides,
		},
		nav: {
			byPlacement: (placement: 'header' | 'footer' | 'menu') =>
				({ header: navLinks, footer: footerLinks, menu: menuItems })[placement] ?? [],
		},
		content: {
			hero: () => heroContent,
			heroAnim: () => heroAnimContent,
			manifesto: () => manifestoContent,
			proofReel: () => proofReelContent,
			servicesGrid: () => servicesGridContent,
			about: () => aboutContent,
			closer: () => closerContent,
			errorPage: (status = 0) => errors[status] ?? errors[0] ?? errorPageContent,
			aboutPage: () => aboutPageContent,
			contactPage: () => contactContent,
			blogPage: () => blogPageContent,
			projectsPage: () => projectsPageContent,
			initialHeroData: () => INITIAL_HERO_DATA,
			metroSvg: () => metroSvg,
		},
	};
}

export type ContentCatalog = ReturnType<typeof createContentCatalog>;
export const catalog = createContentCatalog();
export const resolveErrorPage = catalog.content.errorPage;
