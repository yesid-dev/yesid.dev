// Server-only weather fetch; clients refresh page weather through /api/weather.
import { building } from '$app/env';
import { OPENWEATHER_API_KEY } from '$app/env/private';
import type { Locale } from '#lib/types.ts';
import { DEFAULT_LOCALE } from '#lib/utils/locale.ts';
import type { WeatherData } from '#lib/utils/weather-refresh.ts';

export type { WeatherData };

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The parts of OpenWeather's 2.5 /weather response the card reads. */
export interface OpenWeatherCurrent {
	main: { temp: number; feels_like?: number; humidity?: number };
	weather?: Array<{ id?: number; description?: string; icon?: string }>;
	clouds?: { all?: number };
	wind?: { speed?: number; deg?: number; gust?: number };
	rain?: { '1h'?: number };
	snow?: { '1h'?: number };
	visibility?: number;
	sys?: { sunrise?: number; sunset?: number };
	dt?: number;
}

/** Map an OpenWeather 2.5 /weather response to the card's data. */
export function toWeatherData(data: OpenWeatherCurrent): WeatherData {
	return {
		temp: Math.round(data.main.temp),
		condition: data.weather?.[0]?.description ?? '',
		icon: data.weather?.[0]?.icon ?? '',
		id: num(data.weather?.[0]?.id),
		clouds: num(data.clouds?.all),
		windSpeed: num(data.wind?.speed),
		windDeg: num(data.wind?.deg),
		windGust: num(data.wind?.gust),
		rain1h: num(data.rain?.['1h']),
		snow1h: num(data.snow?.['1h']),
		visibility: num(data.visibility),
		feelsLike: num(data.main?.feels_like),
		humidity: num(data.main?.humidity),
		sunrise: num(data.sys?.sunrise),
		sunset: num(data.sys?.sunset),
		dt: num(data.dt),
	};
}

const OPENWEATHER_LANG: Record<Locale, string> = {
	en: 'en',
	fr: 'fr',
	es: 'es',
};

function openWeatherLang(locale: Locale): string {
	return OPENWEATHER_LANG[locale] ?? OPENWEATHER_LANG[DEFAULT_LOCALE];
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;

interface CacheEntry {
	weather: WeatherData;
	at: number;
}
const cache = new Map<string, CacheEntry>();

/**
 * Fetch current Montreal weather from OpenWeatherMap in the given locale.
 * Returns null while prerendering, when the API key is missing, or on upstream failure.
 */
export async function fetchMontrealWeather(locale: Locale = DEFAULT_LOCALE): Promise<WeatherData | null> {
	if (building || !OPENWEATHER_API_KEY) {
		return null;
	}

	const lang = openWeatherLang(locale);
	const now = Date.now();
	const cached = cache.get(lang);
	if (cached && now - cached.at < CACHE_TTL_MS) {
		return cached.weather;
	}

	try {
		const res = await fetch(
			`https://api.openweathermap.org/data/2.5/weather?q=Montreal,CA&units=metric&lang=${lang}&appid=${OPENWEATHER_API_KEY}`,
			{ signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
		);

		if (res.ok) {
			const data = (await res.json()) as OpenWeatherCurrent;
			const weather = toWeatherData(data);
			cache.set(lang, { weather, at: now });
			return weather;
		}
	} catch {
		// Fall back silently; the card shows city-only UI without weather.
	}

	return null;
}
