// Server-only loader for /services so CMS reads serialize through __data.json.
import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { catalog } from '#lib/catalog/index.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';

export const entries = (() => localeEntries('/services')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load({ params = {} }: { params?: { lang?: string } }) {
	const locale = localeFromParams(params);
	const services = catalog.services.available(locale);
	return {
		services,
		serviceSvgContents: catalog.services.svgContents(services),
	};
}
