import { catalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/contact')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load() {
	return {
		contactPage: catalog.content.contactPage(),
	};
}
