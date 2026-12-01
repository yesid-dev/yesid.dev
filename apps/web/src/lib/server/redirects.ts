// Static legacy-URL 301 redirect table, shared with vercel.json for preview and Playwright parity.

import type { Locale } from '#lib/types.ts';
import { delocalizePath, localizeHref, pathLocale } from '#lib/utils/locale-routing.ts';

const FOUR_AI_TOOLS_SLUGS: Record<Locale, string> = {
	en: 'one-brain-for-four-ai-tools-t3-code-and-notion',
	fr: 'un-seul-cerveau-pour-quatre-outils-dia-t3-code-et-notion',
	es: 'un-solo-cerebro-para-cuatro-herramientas-de-ia-t3-code-y-notion',
};

const FIVE_AI_TOOLS_LEGACY_PATHS = new Set([
	'/blog/one-brain-for-five-ai-tools-t3-code-and-notion',
	'/blog/un-seul-cerveau-pour-cinq-outils-dia-t3-code-et-notion',
	'/blog/un-solo-cerebro-para-cinco-herramientas-de-ia-t3-code-y-notion',
]);

/** Delocalized legacy path -> delocalized replacement path (localized to the request locale). */
const LOCALIZED_REDIRECTS: Readonly<Record<string, string>> = {
	'/tech-stack': '/services',
	'/projects/yesid-dev-design': '/projects/yesid-design',
	'/services/internal-tooling': '/services/data-pipeline',
	'/services/sql-development': '/services/database-engineering',
};

/** Resolve a legacy pathname to its 301 redirect destination, or null if not a legacy URL. */
export function legacyRedirectLocation(pathname: string): string | null {
	const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
	if (normalized === '/work') return '/projects';

	const locale = pathLocale(normalized);
	const base = delocalizePath(normalized);

	const localizedTarget = LOCALIZED_REDIRECTS[base];
	if (localizedTarget) return localizeHref(localizedTarget, locale);

	if (FIVE_AI_TOOLS_LEGACY_PATHS.has(base)) {
		return localizeHref(`/blog/${FOUR_AI_TOOLS_SLUGS[locale]}`, locale);
	}

	return null;
}

/** Build an edge-cacheable 301 response for a legacy pathname, or null when no redirect applies. */
export function resolveLegacyRedirect(pathname: string): Response | null {
	const location = legacyRedirectLocation(pathname);
	if (!location) return null;
	return new Response(null, {
		status: 301,
		headers: {
			location,
			'cache-control': 'public, s-maxage=86400',
		},
	});
}
