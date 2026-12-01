// Client-side weather refresh. Prerendered pages ship without baked weather and hydrate
// from GET /api/weather. EN omits ?lang= so the default edge cache key stays bare;
// fr/es append ?lang= so OpenWeather localizes condition text.

import type { Locale } from '#lib/types.ts';
import { DEFAULT_LOCALE } from '#lib/utils/locale.ts';

export interface WeatherData {
	temp: number;
	condition: string;
	icon: string;
	/** OpenWeather condition id (2xx storm, 3xx drizzle, 5xx rain, 6xx snow, 7xx atmosphere, 80x clouds). */
	id?: number;
	/** Cloud cover, percent. */
	clouds?: number;
	/** Wind in m/s; direction it blows FROM, degrees clockwise from north. */
	windSpeed?: number;
	windDeg?: number;
	windGust?: number;
	/** Precipitation over the last hour, mm. */
	rain1h?: number;
	snow1h?: number;
	/** Visibility in metres (OpenWeather caps it at 10 000). */
	visibility?: number;
	feelsLike?: number;
	humidity?: number;
	/** Unix seconds (UTC). */
	sunrise?: number;
	sunset?: number;
	dt?: number;
}

export async function fetchFreshWeather(locale: Locale): Promise<WeatherData | null> {
	try {
		const url = locale === DEFAULT_LOCALE ? '/api/weather' : `/api/weather?lang=${locale}`;
		const res = await fetch(url);
		if (!res.ok) return null;
		const data = (await res.json()) as WeatherData | null;
		if (data && typeof data.temp === 'number') return data;
		return null;
	} catch {
		return null;
	}
}
