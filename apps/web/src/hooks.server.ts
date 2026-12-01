import '#lib/schemas/config.ts';
import { injectThemeBoot } from '@yesid/ui/head';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { resolveErrorPage } from '#lib/catalog/index.ts';
import { isProductionHostname, NOINDEX_POLICY } from '#lib/server/indexing.ts';
import { resolveLegacyRedirect } from '#lib/server/redirects.ts';
import { delocalizePath, pathLocale } from '#lib/utils/locale-routing.ts';
import { preloadFont } from '@yesid/tokens/fonts';
import localeBoot from '#lib/state/locale-boot.js?raw';
import weatherDaypartBoot from '#lib/state/weather-daypart-boot.js?raw';

const PUBLIC_PAGE_CACHE_CONTROL = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';
const PUBLIC_CDN_CACHE_CONTROL = 'max-age=86400, stale-while-revalidate=604800';
const WEATHER_DAYPART_ROUTES = new Set(['/', '/about']);

function isHtmlPage(response: Response): boolean {
	const contentType = response.headers.get('content-type') ?? '';
	return contentType.includes('text/html');
}

function isDataPage(pathname: string, response: Response): boolean {
	const contentType = response.headers.get('content-type') ?? '';
	return pathname.endsWith('/__data.json') && contentType.includes('application/json');
}

export const handle: Handle = async ({ event, resolve }) => {
	const redirectResponse = resolveLegacyRedirect(event.url.pathname);
	if (redirectResponse) return redirectResponse;

	// Path-derived language keeps each URL cacheable and covers error renders.
	const lang = pathLocale(event.url.pathname);
	const includeWeatherBoot = WEATHER_DAYPART_ROUTES.has(delocalizePath(event.url.pathname));
	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			injectThemeBoot(
				html
					.replace('%lang%', lang)
					.replace('%yesid.localeBoot%', () => `<script>${localeBoot}</script>`)
					.replace('%yesid.weatherDaypartBoot%', () =>
						includeWeatherBoot ? `<script>${weatherDaypartBoot}</script>` : '',
					),
			),
		// Preload self-hosted variable fonts (+ js/css) via Link headers so woff2 files are discovered early.
		preload: ({ type, path }) =>
			type === 'js' || type === 'css' || (type === 'font' && preloadFont(path)),
	});
	if (!isProductionHostname(event.url.hostname)) {
		response.headers.set('x-robots-tag', NOINDEX_POLICY);
	}
	if (
		event.request.method === 'GET' &&
		response.status === 200 &&
		(isHtmlPage(response) || isDataPage(event.url.pathname, response))
	) {
		response.headers.set('cdn-cache-control', PUBLIC_CDN_CACHE_CONTROL);
		response.headers.set('vercel-cdn-cache-control', PUBLIC_CDN_CACHE_CONTROL);
		if (isHtmlPage(response)) {
			response.headers.set('cache-control', PUBLIC_PAGE_CACHE_CONTROL);
		}
	}
	return response;
};

/* Status-specific and generic error copy are generated together. */
export const handleError: HandleServerError = ({ error, event, kind }) => {
	if (kind === 'app') return;
	const status = kind === 'unknown' ? 500 : error.status;
	if (status !== 404) {
		console.error(`[handleError] ${status} ${event.url.pathname}`, error);
	}

	const message =
		kind !== 'unknown'
			? error.message
			: error instanceof Error
				? error.message
				: typeof error === 'string'
					? error
					: 'An unexpected error occurred';

	const cmsErrorPage = resolveErrorPage(status);

	return { message, cmsErrorPage };
};
