// Synchronous page SEO resolution for static, dynamic, and error routes.
// Validates once at the resolvePageSeo() boundary.

import { stripHtml } from '@repo/shared/utils/text';
import { PageSeoSchema, type PageSeo } from '@repo/shared/schemas';
import { catalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { ownerPhone as generatedOwnerPhone } from '#lib/content/site-owner-phone.server.ts';
import { asset, assetImage } from '#lib/directus/assets.ts';
import { BLOG_TRANSLATION_LOCALES, findBlogTranslationVariants } from '#lib/blog/translations.ts';
import { ogImagePath } from '#lib/og/og-path.ts';
import { projectCopy } from '#lib/og/project-copy.ts';
import { SHARE_CTA, withShareCta } from '#lib/og/share-copy.ts';
import type {
	Locale,
	LocalizedString,
	RouteSeoOverride,
	SchemaOrgNode,
	SiteMeta,
	SiteSeoDefaults,
} from '#lib/types.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import {
	buildBlogPostingNode,
	buildCollectionRouteNodes,
	buildCreativeWorkNode,
	buildPersonNode,
	buildProfessionalServiceNode,
	buildProfilePageNode,
	buildRouteBreadcrumbNode,
	buildServiceNode,
	buildWebSiteNode,
} from './jsonld';
import {
	appendBrandPerLocale,
	canonicalFor,
	errorSeoFallback,
	errorTitleBody,
	fitTitle,
	SERVICE_OG_CARD_IDS,
	shareImageAlt,
	shareImageAltPerLocale,
	SITE_HOST,
	titleForSeo,
} from './site';

export { appendBrandPerLocale, errorSeoFallback, errorTitleBody, shareImageAltPerLocale, titleForSeo };

export interface CodeRouteSeoDefaults {
	ogType: PageSeo['ogType'];
	noIndex: boolean;
	fallbackTitle: { en: string; fr?: string; es?: string };
	composedTitleStrategy: 'verbatim' | 'append-brand';
	jsonLdFactory: (
		siteMeta: SiteMeta,
		locale: Locale,
		seoCopy: { titleBody: LocalizedString; description: LocalizedString },
	) => SchemaOrgNode[];
}

export const codeRouteSeoDefaults: Record<string, CodeRouteSeoDefaults> = {
	'/': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Websites, Automation, Data & Software in Montréal | yesid.' },
		composedTitleStrategy: 'verbatim',
		jsonLdFactory: (sm, locale) => [
			buildPersonNode(sm, locale),
			buildProfessionalServiceNode(sm, locale),
			buildWebSiteNode(sm, locale),
			buildProfilePageNode(canonicalFor('/', locale)),
		],
	},
	'/about': {
		ogType: 'profile',
		noIndex: false,
		fallbackTitle: { en: 'About Yesid' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (sm, locale) => [
			buildPersonNode(sm, locale),
			buildProfilePageNode(canonicalFor('/about', locale)),
			buildRouteBreadcrumbNode('/about', locale, [['/about', 'About']]),
		],
	},
	'/contact': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Contact' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (_sm, locale) => [
			buildRouteBreadcrumbNode('/contact', locale, [['/contact', 'Contact']]),
		],
	},
	'/services': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Services' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (_sm, locale, seoCopy) =>
			buildCollectionRouteNodes({
				path: '/services',
				locale,
				nameFallback: 'Services',
				description: resolveLocale(seoCopy.description, locale),
			}),
	},
	'/projects': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Projects' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (_sm, locale, seoCopy) =>
			buildCollectionRouteNodes({
				path: '/projects',
				locale,
				nameFallback: 'Projects',
				description: resolveLocale(seoCopy.description, locale),
			}),
	},
	'/blog': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Blog' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (_sm, locale, seoCopy) =>
			buildCollectionRouteNodes({
				path: '/blog',
				locale,
				nameFallback: 'Blog',
				description: resolveLocale(seoCopy.description, locale),
			}),
	},
	'/blog/personal': {
		ogType: 'website',
		noIndex: false,
		fallbackTitle: { en: 'Personal Blog', fr: 'Blogue perso' },
		composedTitleStrategy: 'append-brand',
		jsonLdFactory: (_sm, locale, seoCopy) =>
			buildCollectionRouteNodes({
				path: '/blog/personal',
				locale,
				nameFallback: 'Personal Blog',
				description: resolveLocale(seoCopy.description, locale),
				crumbs: [
					['/blog', 'Blog'],
					['/blog/personal', 'Personal'],
				],
			}),
	},
};

export interface ComposePageSeoArgs {
	routeId: string;
	locale: Locale;
	siteMeta: SiteMeta;
	siteSeoDefaults: SiteSeoDefaults;
	routeOverride: RouteSeoOverride | undefined;
	codeDefaults: CodeRouteSeoDefaults;
}

/** Compose final PageSeo for a static site page. */
export function composePageSeo(args: ComposePageSeoArgs): PageSeo {
	const { routeId, locale, siteMeta, siteSeoDefaults, routeOverride, codeDefaults } = args;
	const titleBody: LocalizedString = (routeOverride?.title ?? codeDefaults.fallbackTitle) as LocalizedString;

	const title: LocalizedString =
		codeDefaults.composedTitleStrategy === 'verbatim'
			? {
					en: fitTitle(titleBody.en, 70),
					...(titleBody.fr && { fr: fitTitle(titleBody.fr, 70) }),
					...(titleBody.es && { es: fitTitle(titleBody.es, 70) }),
				}
			: appendBrandPerLocale(titleBody, siteMeta.name);

	const description: LocalizedString =
		(routeOverride?.description as LocalizedString | undefined) ??
		siteSeoDefaults.defaultDescription;
	const seoCopy = { titleBody, description };
	const ogImageUuid = routeOverride?.ogImage ?? siteSeoDefaults.defaultOgImage;
	const canonical = canonicalFor(routeId === '/' ? '/' : routeId, locale);

	const seo: PageSeo = {
		title,
		description,
		canonical,
		ogType: codeDefaults.ogType,
		noIndex: codeDefaults.noIndex,
		jsonLd: codeDefaults.jsonLdFactory(siteMeta, locale, seoCopy),
	};

	if (ogImageUuid) {
		seo.ogImage = {
			url: asset(ogImageUuid, 'og-1200'),
			alt: shareImageAltPerLocale(titleBody, siteMeta.name),
			width: 1200,
			height: 630,
		};
	}

	return seo;
}

export interface FactoryArgs {
	params: Record<string, string>;
	locale: Locale;
	catalog: ContentCatalog;
	siteMeta: SiteMeta;
	siteSeoDefaults: SiteSeoDefaults;
}

function fitDescriptionForSeo(
	desc: { en: string; fr?: string; es?: string } | undefined,
	fallback: { en: string; fr?: string; es?: string },
): { en: string; fr?: string; es?: string } {
	if (!desc) return fallback;
	if (Object.values(desc).some((text) => text !== undefined && (text.length < 50 || text.length > 200))) {
		return fallback;
	}
	return desc;
}

export function servicesIdSeoFactory(args: FactoryArgs): PageSeo {
	const { params, locale, catalog: content, siteMeta, siteSeoDefaults } = args;
	const service = content.services.byId(params.id);
	if (!service) throw new Error(`Unknown service id: ${params.id}`);
	const canonicalUrl = canonicalFor(`/services/${service.id}`, locale);
	const seo: PageSeo = {
		title: appendBrandPerLocale(service.title, siteMeta.name),
		description: fitDescriptionForSeo(
			service.seoDescription ?? service.description,
			siteSeoDefaults.defaultDescription,
		),
		canonical: canonicalUrl,
		ogType: 'article',
		noIndex: false,
		jsonLd: [
			buildServiceNode(service, locale),
			buildRouteBreadcrumbNode(`/services/${service.id}`, locale, [
				['/services', 'Services'],
				[`/services/${service.id}`, '', resolveLocale(service.title, locale)],
			]),
		],
	};

	if (SERVICE_OG_CARD_IDS.has(service.id)) {
		seo.ogImage = {
			url: `/og/services/${service.id}.png`,
			alt: shareImageAltPerLocale(service.title, siteMeta.name),
			width: 1200,
			height: 630,
		};
	}

	return seo;
}

export function projectsSlugSeoFactory(args: FactoryArgs): PageSeo {
	const { params, locale, catalog: content, siteMeta, siteSeoDefaults } = args;
	const project = content.projects.bySlug(params.slug);
	if (!project) throw new Error(`Unknown project slug: ${params.slug}`);
	const descriptionFor = (language: Locale) =>
		projectCopy(project, language, siteSeoDefaults.defaultDescription).description;
	const desc = { en: descriptionFor('en'), fr: descriptionFor('fr'), es: descriptionFor('es') };
	const canonicalUrl = canonicalFor(`/projects/${project.slug}`, locale);
	const seo: PageSeo = {
		title: appendBrandPerLocale(project.title, siteMeta.name),
		description: desc,
		canonical: canonicalUrl,
		ogType: 'article',
		noIndex: false,
		jsonLd: [
			buildCreativeWorkNode(project, locale),
			buildRouteBreadcrumbNode(`/projects/${project.slug}`, locale, [
				['/projects', 'Projects'],
				[`/projects/${project.slug}`, '', resolveLocale(project.title, locale)],
			]),
		],
	};

	if (project.title?.en && project.title.en.length > 0) {
		seo.ogImage = {
			url: ogImagePath('project', project.slug, locale),
			alt: shareImageAltPerLocale(project.title, siteMeta.name),
			width: 1200,
			height: 630,
		};
	}

	return seo;
}

export function blogSlugSeoFactory(args: FactoryArgs): PageSeo {
	const { params, locale, catalog: content, siteMeta, siteSeoDefaults } = args;
	const post = content.blog.bySlug(params.slug);
	const posts = content.blog.all();
	if (!post) throw new Error(`Unknown blog slug: ${params.slug}`);
	if (!content.isAvailable({ kind: 'post', entity: post }, locale)) {
		throw new Error(`Blog slug ${params.slug} is not available in locale ${locale}`);
	}
	const translationVariants = findBlogTranslationVariants(posts, post.translationKey);
	if (!translationVariants[post.lang]) {
		throw new Error(`Unknown blog translation group: ${post.translationKey}`);
	}
	const canonicalUrl = canonicalFor(`/blog/${post.slug}`, post.lang);
	const localeAlternates = Object.fromEntries(
		BLOG_TRANSLATION_LOCALES.flatMap((translationLocale) => {
			const variant = translationVariants[translationLocale];
			if (!variant) return [];
			return [[translationLocale, canonicalFor(`/blog/${variant.slug}`, translationLocale)]];
		}),
	) as Partial<Record<Locale, string>>;
	const description = fitDescriptionForSeo(
		{ en: withShareCta(post.seoDescription ?? post.excerpt, SHARE_CTA.blog.label[post.lang]) },
		siteSeoDefaults.defaultDescription,
	);
	const coverSource = post.coverImage ? assetImage(post.coverImage, 'og-1200') : undefined;
	const portraitCover = (coverSource?.height ?? 0) > (coverSource?.width ?? Infinity);
	const shareCover = portraitCover ? undefined : coverSource;
	const rawImageUrl = shareCover?.src ?? (portraitCover ? ogImagePath('blog', post.slug, locale) : undefined);
	const imageUrl = rawImageUrl ? new URL(rawImageUrl, SITE_HOST).href : undefined;
	const seo: PageSeo = {
		title: { en: titleForSeo(post.seoTitle, post.title, siteMeta.name) },
		description,
		canonical: canonicalUrl,
		ogType: 'article',
		noIndex: false,
		localeAlternates,
		localeHandoffId: `blog:${post.translationKey}`,
		jsonLd: [
			buildBlogPostingNode(post, locale, { imageUrl }),
			buildRouteBreadcrumbNode(`/blog/${post.slug}`, locale, [
				['/blog', 'Blog'],
				[`/blog/${post.slug}`, '', post.title],
			]),
		],
	};

	if (post.title && post.title.length > 0) {
		seo.ogImage = {
			url: ogImagePath('blog', post.slug, locale),
			alt: shareImageAltPerLocale({ en: post.title }, siteMeta.name),
			width: 1200,
			height: 630,
		};
	}

	return seo;
}

/** First substantive body paragraph, tags stripped, clamped into the 50 to 200 char SEO band. */
function legalDescriptionFor(doc: { blocks: Array<{ type: string; data: unknown }> } | undefined): string | undefined {
	for (const block of doc?.blocks ?? []) {
		if (block.type !== 'paragraph') continue;
		const text = stripHtml(String((block.data as { text?: string }).text ?? ''))
			.replace(/\s+/g, ' ')
			.trim();
		if (text.length < 50) continue;
		if (text.length <= 200) return text;
		const cut = text.slice(0, 197);
		return `${cut.slice(0, cut.lastIndexOf(' '))}...`;
	}
	return undefined;
}

export function legalSlugSeoFactory(args: FactoryArgs): PageSeo {
	const { params, locale, catalog: content, siteMeta, siteSeoDefaults } = args;
	const page = content.legal.bySlug(params.slug);
	if (!page) throw new Error(`Unknown legal slug: ${params.slug}`);
	const canonicalUrl = canonicalFor(`/legal/${page.slug}`, locale);
	const enDescription = legalDescriptionFor(page.body.en);
	const frDescription = legalDescriptionFor(page.body.fr);
	const esDescription = legalDescriptionFor(page.body.es);
	return {
		title: appendBrandPerLocale(page.title, siteMeta.name),
		description: {
			en: enDescription ?? siteSeoDefaults.defaultDescription.en,
			...(frDescription && { fr: frDescription }),
			...(esDescription && { es: esDescription }),
		},
		canonical: canonicalUrl,
		ogType: 'website',
		noIndex: false,
		jsonLd: [
			buildRouteBreadcrumbNode(`/legal/${page.slug}`, locale, [
				[`/legal/${page.slug}`, '', resolveLocale(page.title, locale)],
			]),
		],
	};
}

export const routeSeoFactories: Record<string, (args: FactoryArgs) => PageSeo> = {
	'/services/[id]': servicesIdSeoFactory,
	'/projects/[slug]': projectsSlugSeoFactory,
	'/blog/[slug]': blogSlugSeoFactory,
	'/legal/[slug]': legalSlugSeoFactory,
};

export function resolvePageSeo(
	routeId: string,
	locale: Locale,
	params: Record<string, string> = {},
	options: { catalog?: ContentCatalog; ownerPhone?: string } = {},
): PageSeo {
	const content = options.catalog ?? catalog;
	const siteMeta = content.meta.site();
	const siteSeoDefaults = content.meta.siteSeoDefaults();
	const dynamicFactory = routeSeoFactories[routeId];
	if (dynamicFactory) {
		return PageSeoSchema.parse(dynamicFactory({ params, locale, catalog: content, siteMeta, siteSeoDefaults }));
	}
	if (routeId === '/__error') {
		return PageSeoSchema.parse(
			errorSeoFallback({
				locale,
				siteMeta,
				siteSeoDefaults,
				titleBody: content.content.errorPage().browserTitle,
			}),
		);
	}
	const codeDefaults = codeRouteSeoDefaults[routeId];
	if (!codeDefaults) {
		throw new Error(`[page-seo] Unknown route id: ${routeId}. Add an entry in lib/seo/resolve.ts.`);
	}
	const phone = options.ownerPhone ?? generatedOwnerPhone;
	const jsonLdSiteMeta = phone ? { ...siteMeta, owner: { ...siteMeta.owner, phone } } : siteMeta;
	return PageSeoSchema.parse(
		composePageSeo({
			routeId,
			locale,
			siteMeta: jsonLdSiteMeta,
			siteSeoDefaults,
			codeDefaults,
			routeOverride: content.meta.routeOverrides().find((entry) => entry.path === routeId),
		}),
	);
}
