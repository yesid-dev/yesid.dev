// Site-level SEO constants, canonical URL helpers, and head prop composition.

import { building } from '$app/env';
import type { SeoHeadProps } from '@yesid/ui/head';
import type { Locale, LocalizedString, PageSeo, SiteMeta, SiteSeoDefaults } from '#lib/types.ts';
import { AVAILABLE_LOCALES, DEFAULT_LOCALE, resolveLocale } from '#lib/utils/locale.ts';
import { delocalizePath, localizeHref, localizeUrl } from '#lib/utils/locale-routing.ts';

export const SITE_HOST = 'https://yesid.dev';

// Cities served in person. Everywhere else in SERVICE_COUNTRY is served remotely.
// The Google Business Profile stays local: Google limits its area to about two hours of driving.
export const SERVICE_CITIES = ['Gatineau', 'Ottawa', 'Montréal', 'Laval', 'Longueuil', 'Sherbrooke', 'Québec City'] as const;
export const SERVICE_COUNTRY = 'Canada';

export const GBP_PROFILE_URL = 'https://www.google.com/maps?cid=5599969099190130938';
export const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@yesid-dev';

export const DEFAULT_OG_IMAGE = '/og/default.en.png';
export const SITE_NAME = 'yesid.';
const TWITTER_HANDLE = '@mgkDante';

export { AVAILABLE_LOCALES, DEFAULT_LOCALE };

/** Services with a committed share card under static/og/services/<id>.png (and .fr/.es siblings). */
export const SERVICE_OG_CARD_IDS: ReadonlySet<string> = new Set([
	'database-engineering',
	'data-pipeline',
	'analytics-reporting',
	'web-development',
]);

/** Static EN OG cards under /og/routes/ and /og/services/ that ship committed .fr/.es siblings. */
const LOCALIZED_OG_CARDS: ReadonlySet<string> = new Set([
	'/og/routes/about.png',
	'/og/routes/contact.png',
	'/og/routes/projects.png',
	'/og/routes/services.png',
	...Array.from(SERVICE_OG_CARD_IDS, (id) => `/og/services/${id}.png`),
]);

/** Robots tag for indexable pages. Noindex pages receive their tag from SeoHead. */
export function pageRobots({ noIndex }: Pick<PageSeo, 'noIndex'>): string | undefined {
	return noIndex ? undefined : 'max-image-preview:large';
}

/** One image description format, including titles already branded by the home or title composer. */
export function shareImageAlt(title: string, brand: string): string {
	let body = title;
	for (const separator of [' | ', ' · ', ' \u2014 ']) {
		if (body.startsWith(`${brand}${separator}`)) body = body.slice(brand.length + separator.length);
	}
	const suffix = ` | ${brand}`;
	if (body.endsWith(suffix)) body = body.slice(0, -suffix.length);
	return `${body}${suffix}`;
}

/** Default OG image path for a locale, falling back to EN for unavailable locales. */
function defaultOgImageFor(locale: Locale): string {
	if (AVAILABLE_LOCALES.includes(locale)) return `/og/default.${locale}.png`;
	return DEFAULT_OG_IMAGE;
}

/** Swap a static EN OG card for its per-locale sibling when committed variants exist. */
export function localizeOgCard(url: string, locale: Locale): string {
	if (locale === DEFAULT_LOCALE || !AVAILABLE_LOCALES.includes(locale)) return url;
	if (!LOCALIZED_OG_CARDS.has(url)) return url;
	return url.replace(/\.png$/, `.${locale}.png`);
}

/** Unavailable locales canonicalize to English; available locales get their own prefixed canonical. */
export function canonicalFor(pathname: string, locale: Locale): string {
	const trimmed = pathname.replace(/\/+$/, '');
	const base = delocalizePath(trimmed === '' ? '/' : trimmed);
	const effective =
		locale !== DEFAULT_LOCALE && AVAILABLE_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE;
	const prefix = effective === DEFAULT_LOCALE ? '' : `/${effective}`;
	return `${SITE_HOST}${prefix}${base === '/' ? '' : base}`;
}

/**
 * Current page in `target` for the language switch: exact translated alternate when present
 * (or the blog index when missing), else the same path with query and hash preserved.
 */
export function languageHref(url: URL, target: Locale, alternates?: Partial<Record<Locale, string>>): string {
	if (!alternates) return localizeUrl(url, target);
	const suffix = building ? '' : url.search + url.hash;
	const exact = alternates[target];
	if (!exact) return localizeHref('/blog', target) + suffix;
	const href = new URL(exact, url.origin);
	return (href.origin === new URL(SITE_HOST).origin ? href.pathname : href.href) + suffix;
}

/** Resolve PageSeo into SeoHead props for one locale. */
export function seoHeadProps(seo: PageSeo, locale: Locale, themeColor?: string): SeoHeadProps {
	const title = resolveLocale(seo.title, locale);
	const image = seo.ogImage ? localizeOgCard(seo.ogImage.url, locale) : defaultOgImageFor(locale);
	const path = seo.canonical.replace(SITE_HOST, '') || '/';
	const locales = seo.localeAlternates
		? AVAILABLE_LOCALES.filter((l) => Boolean(seo.localeAlternates?.[l]))
		: AVAILABLE_LOCALES;
	const xDefault = seo.localeAlternates ? seo.localeAlternates.en : canonicalFor(path, 'en');
	return {
		title,
		description: resolveLocale(seo.description, locale),
		siteName: SITE_NAME,
		canonical: seo.canonical,
		alternates: seo.singleLocale
			? []
			: [
					...locales.map((l) => ({ hreflang: l, href: seo.localeAlternates?.[l] ?? canonicalFor(path, l) })),
					...(xDefault ? [{ hreflang: 'x-default', href: xDefault }] : []),
				],
		ogLocale: `${locale}_CA`,
		ogLocaleAlternates: locales.filter((l) => l !== locale).map((l) => `${l}_CA`),
		image: {
			url: image.startsWith('http') ? image : `${SITE_HOST}${image}`,
			alt: seo.ogImage ? resolveLocale(seo.ogImage.alt, locale) : shareImageAlt(title, SITE_NAME),
			width: seo.ogImage?.width,
			height: seo.ogImage?.height,
		},
		type: seo.ogType,
		noIndex: seo.noIndex,
		twitter: { site: TWITTER_HANDLE, creator: TWITTER_HANDLE },
		themeColor,
		jsonLd: seo.jsonLd,
	};
}

export function fitTitle(text: string, limit: number): string {
	if (text.length <= limit) return text;
	const clipped = text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/u, '');
	const boundary = clipped.lastIndexOf(' ');
	const words = boundary > 0 ? clipped.slice(0, boundary) : clipped;
	return `${words.replace(/[\s,;:·\u2013\u2014-]+$/u, '')}…`;
}

/** Keep the brand suffix intact; prefer a fitting fallback before shortening editorial copy. */
export function titleForSeo(primary: string | undefined, fallback: string, brand: string): string {
	const suffix = ` | ${brand}`;
	const preferred = primary?.trim() || fallback.trim();
	if (preferred.length + suffix.length <= 70) return `${preferred}${suffix}`;
	const fallbackBody = fallback.trim();
	if (fallbackBody.length + suffix.length <= 70) return `${fallbackBody}${suffix}`;
	return `${fitTitle(preferred, 70 - suffix.length)}${suffix}`;
}

export function appendBrandPerLocale(body: LocalizedString, brand: string): LocalizedString {
	return {
		en: titleForSeo(undefined, body.en, brand),
		...(body.fr && { fr: titleForSeo(undefined, body.fr, brand) }),
		...(body.es && { es: titleForSeo(undefined, body.es, brand) }),
	};
}

export function shareImageAltPerLocale(body: LocalizedString, brand: string): LocalizedString {
	return {
		en: shareImageAlt(body.en, brand),
		...(body.fr && { fr: shareImageAlt(body.fr, brand) }),
		...(body.es && { es: shareImageAlt(body.es, brand) }),
	};
}

const DEFAULT_ERROR_TITLE: LocalizedString = { en: 'Not Found' };

/** The status row's browser tab title, then the code 0 row's, then the default text. */
export function errorTitleBody(
	rowsByStatus: Readonly<Record<number, { browserTitle?: LocalizedString } | undefined>>,
	status?: number,
): LocalizedString {
	return (
		(status === undefined ? undefined : rowsByStatus[status]?.browserTitle) ??
		rowsByStatus[0]?.browserTitle ??
		DEFAULT_ERROR_TITLE
	);
}

/** Last-resort error SEO (noIndex: true, no structured data). */
export function errorSeoFallback(args: {
	locale: Locale;
	siteMeta: SiteMeta;
	siteSeoDefaults: SiteSeoDefaults;
	titleBody?: LocalizedString;
}): PageSeo {
	const { siteMeta, siteSeoDefaults, titleBody = DEFAULT_ERROR_TITLE } = args;
	return {
		title: appendBrandPerLocale(titleBody, siteMeta.name),
		description: siteSeoDefaults.defaultDescription,
		canonical: SITE_HOST,
		ogType: 'website',
		noIndex: true,
	};
}
