import { error } from '@sveltejs/kit';
import { catalog } from '#lib/catalog/index.ts';
import { legalEntries } from '#lib/server/prerender-entries.ts';
import { prepareTableBlocks } from '#lib/server/code-highlights.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import { localeFromParams } from '#lib/utils/locale-routing.ts';

export const entries = legalEntries;
export const prerender = entries().length > 0;

export function load({ params }: { params: { slug: string; lang?: string } }) {
	const locale = localeFromParams(params);
	const legalPage = catalog.legal.find(params.slug, locale);
	if (!legalPage) error(404, 'Legal page not found');
	return {
		legalPage,
		preparedTables: prepareTableBlocks(resolveLocale(legalPage.body, locale)),
	};
}
