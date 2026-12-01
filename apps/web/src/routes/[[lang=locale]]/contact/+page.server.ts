import { catalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { WeatherData } from '#lib/utils/weather-refresh.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/contact')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

// Prerendered pages ship without baked weather and hydrate live from /api/weather.
export function load() {
	return {
		contactPage: catalog.content.contactPage(),
		weather: null as WeatherData | null,
	};
}
