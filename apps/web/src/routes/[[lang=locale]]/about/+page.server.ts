import { catalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/about')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load() {
	return {
		aboutPage: catalog.content.aboutPage(),
	};
}
