// Pure JSON-LD builders mapping domain models to schema.org graph nodes.
// Validation runs once at the resolvePageSeo() boundary.

import type {
	BlogPosting,
	BreadcrumbList,
	CollectionPage,
	CreativeWork,
	Person,
	ProfessionalService,
	ProfilePage,
	Service as ServiceNode,
	WebSite,
} from '@repo/shared/schemas/jsonld';
import { extractText } from '@repo/shared';
import type { BlogPost, Locale, Project, Service as ServiceDomain, SiteMeta } from '#lib/types.ts';
import { resolveSitePage } from '#lib/catalog/availability.ts';
import { AVAILABLE_LOCALES, DEFAULT_LOCALE, resolveLocale } from '#lib/utils/locale.ts';
import {
	buildBreadcrumbListJsonLd,
	buildCollectionPageJsonLd,
	buildProfilePageJsonLd,
	buildWebSiteJsonLd,
} from '@yesid/seo-kit/jsonld';
import { canonicalFor, GBP_PROFILE_URL, SERVICE_CITIES, SERVICE_COUNTRY, SITE_HOST, YOUTUBE_CHANNEL_URL } from './site';

export const PERSON_ID = `${SITE_HOST}/#person`;
export const WEBSITE_ID = `${SITE_HOST}/#website`;
const BUSINESS_ID = `${SITE_HOST}/#business`;

export const BRAND_LOGO = `${SITE_HOST}/brand/mark-512.png`;
export const PERSON_IMAGE = `${SITE_HOST}/images/about/headshot.webp`;

function serviceAreaNodes() {
	return [
		{ '@type': 'Country' as const, name: SERVICE_COUNTRY },
		...SERVICE_CITIES.map((name) => ({ '@type': 'City' as const, name })),
	];
}

function knowsLanguage(): string[] {
	return [...AVAILABLE_LOCALES];
}

export function buildPersonNode(meta: SiteMeta, locale: Locale = DEFAULT_LOCALE): Person {
	const sameAs: string[] = [];
	if (meta.links.github) sameAs.push(meta.links.github);
	if (meta.links.linkedin) sameAs.push(meta.links.linkedin);
	if (meta.links.upwork) sameAs.push(meta.links.upwork);
	sameAs.push(YOUTUBE_CHANNEL_URL);

	return {
		'@type': 'Person',
		'@id': PERSON_ID,
		name: meta.owner.name,
		jobTitle: resolveLocale(meta.owner.jobTitle, locale),
		image: PERSON_IMAGE,
		...(meta.owner.phone ? { telephone: meta.owner.phone } : {}),
		url: SITE_HOST,
		email: meta.links.email,
		sameAs,
		knowsAbout: [...meta.owner.knowsAbout],
		knowsLanguage: knowsLanguage(),
		address: {
			'@type': 'PostalAddress',
			addressLocality: meta.owner.address.locality,
			addressRegion: meta.owner.address.region,
			addressCountry: meta.owner.address.country,
		},
	};
}

export function buildWebSiteNode(meta: SiteMeta, locale: Locale = DEFAULT_LOCALE): WebSite {
	return buildWebSiteJsonLd({
		id: WEBSITE_ID,
		name: meta.name,
		url: SITE_HOST,
		description: resolveLocale(meta.description, locale),
		publisher: { '@id': PERSON_ID },
	}) as WebSite;
}

export function buildProfessionalServiceNode(
	meta: SiteMeta,
	locale: Locale = DEFAULT_LOCALE,
): ProfessionalService {
	const sameAs: string[] = [];
	if (meta.links.github) sameAs.push(meta.links.github);
	if (meta.links.linkedin) sameAs.push(meta.links.linkedin);
	if (meta.links.upwork) sameAs.push(meta.links.upwork);
	sameAs.push(GBP_PROFILE_URL, YOUTUBE_CHANNEL_URL);

	return {
		'@type': 'ProfessionalService',
		'@id': BUSINESS_ID,
		name: new URL(SITE_HOST).host,
		url: SITE_HOST,
		logo: BRAND_LOGO,
		description: resolveLocale(meta.description, locale),
		...(meta.owner.phone ? { telephone: meta.owner.phone } : {}),
		address: {
			'@type': 'PostalAddress',
			addressLocality: meta.owner.address.locality,
			addressRegion: meta.owner.address.region,
			addressCountry: meta.owner.address.country,
		},
		areaServed: serviceAreaNodes(),
		founder: { '@id': PERSON_ID },
		sameAs,
		knowsAbout: [...meta.owner.knowsAbout],
		knowsLanguage: knowsLanguage(),
	};
}

export interface BreadcrumbInput {
	name: string;
	url: string;
}

export function buildProfilePageNode(canonicalUrl: string): ProfilePage {
	return buildProfilePageJsonLd({
		id: `${canonicalUrl}#profilepage`,
		mainEntity: { '@id': PERSON_ID },
	}) as ProfilePage;
}

export function buildBreadcrumbListNode(
	items: readonly BreadcrumbInput[],
	canonicalUrl: string,
): BreadcrumbList {
	return buildBreadcrumbListJsonLd({
		id: `${canonicalUrl}#breadcrumb`,
		items,
	}) as BreadcrumbList;
}

export function buildCollectionPageNode(args: {
	name: string;
	description: string;
	url: string;
}): CollectionPage {
	return buildCollectionPageJsonLd({
		id: `${args.url}#collectionpage`,
		name: args.name,
		description: args.description,
		url: args.url,
	}) as CollectionPage;
}

export function buildBlogPostingNode(
	post: BlogPost,
	_locale: Locale,
	opts: { imageUrl?: string } = {},
): BlogPosting {
	const canonicalUrl = canonicalFor(`/blog/${post.slug}`, post.lang);
	return {
		'@type': 'BlogPosting',
		'@id': canonicalUrl,
		headline: post.title,
		description: post.seoDescription ?? post.excerpt,
		inLanguage: post.lang,
		datePublished: post.date,
		...(post.dateModified && { dateModified: post.dateModified }),
		author: { '@id': PERSON_ID },
		publisher: { '@id': PERSON_ID },
		mainEntityOfPage: canonicalUrl,
		...(post.tags.length > 0 && { keywords: post.tags }),
		...(opts.imageUrl && { image: opts.imageUrl }),
	};
}

export function buildServiceNode(service: ServiceDomain, locale: Locale): ServiceNode {
	const canonicalUrl = canonicalFor(`/services/${service.id}`, locale);
	return {
		'@type': 'Service',
		'@id': canonicalUrl,
		name: resolveLocale(service.title, locale),
		description: resolveLocale(service.description, locale),
		// Stable EN station name so every locale resolves to the same service category.
		serviceType: resolveLocale(service.title, DEFAULT_LOCALE),
		provider: { '@id': PERSON_ID },
		areaServed: serviceAreaNodes(),
	};
}

export function buildCreativeWorkNode(project: Project, locale: Locale): CreativeWork {
	const canonicalUrl = canonicalFor(`/projects/${project.slug}`, locale);
	return {
		'@type': 'CreativeWork',
		'@id': canonicalUrl,
		name: resolveLocale(project.title, locale),
		description: extractText(resolveLocale(project.description, locale)),
		url: canonicalUrl,
		author: { '@id': PERSON_ID },
		creator: { '@id': PERSON_ID },
		about: project.stack,
	};
}

export type RouteCrumb = readonly [path: string, fallback: string, name?: string];

function crumbName(path: string, locale: Locale, fallback: string): string {
	const page = resolveSitePage(path);
	return page ? resolveLocale(page.title, locale) : fallback;
}

export function buildRouteBreadcrumbNode(
	routePath: string,
	locale: Locale,
	descendants: readonly RouteCrumb[],
): BreadcrumbList {
	const crumbs: readonly RouteCrumb[] = [['/', 'Home'], ...descendants];
	return buildBreadcrumbListNode(
		crumbs.map(([path, fallback, name]) => ({
			name: name ?? crumbName(path, locale, fallback),
			url: canonicalFor(path, locale),
		})),
		canonicalFor(routePath, locale),
	);
}

export function buildCollectionRouteNodes(args: {
	path: string;
	locale: Locale;
	nameFallback: string;
	description: string;
	crumbs?: readonly RouteCrumb[];
}): [CollectionPage, BreadcrumbList] {
	const canonicalUrl = canonicalFor(args.path, args.locale);
	const crumbs = args.crumbs ?? [[args.path, args.nameFallback] as const];
	return [
		buildCollectionPageNode({
			name: crumbName(args.path, args.locale, args.nameFallback),
			description: args.description,
			url: canonicalUrl,
		}),
		buildRouteBreadcrumbNode(args.path, args.locale, crumbs),
	];
}
