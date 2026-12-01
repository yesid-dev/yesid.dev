import { loadBlogCategory } from '../blog-category-loader';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import type { EntryGenerator } from './$types';
import { localeFromParams } from '#lib/utils/locale-routing.ts';

export const entries = (() => localeEntries('/blog/personal')) satisfies EntryGenerator;
export const prerender = entries().length > 0;

export function load({ params }: { params: Record<string, string> }) {
	return loadBlogCategory('personal', localeFromParams(params));
}
