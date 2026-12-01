// Refresh CDN-stale page weather with a separate 30-minute cache; null responses are never cached.
import type { RequestHandler } from './$types';
import { fetchMontrealWeather } from '#lib/server/weather.ts';
import { isSupportedLocale, DEFAULT_LOCALE } from '#lib/utils/locale.ts';
import type { Locale } from '#lib/types.ts';

// Stays on the lambda: prerendered pages ship without baked weather and hydrate from here.
export const prerender = false;

function localeFromQuery(url: URL): Locale {
	const lang = url.searchParams.get('lang');
	return isSupportedLocale(lang) ? lang : DEFAULT_LOCALE;
}

export const GET: RequestHandler = async ({ url }) => {
	const weather = await fetchMontrealWeather(localeFromQuery(url));
	return Response.json(weather, {
		headers: {
			'cache-control':
				weather === null
					? 'no-store'
					: 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600',
		},
	});
};
