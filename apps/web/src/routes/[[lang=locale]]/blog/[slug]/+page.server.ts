import { error } from '@sveltejs/kit';
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { extractHeadings, extractText, wordCount, readingTime } from '@repo/shared';
import { blogEntries } from '#lib/server/prerender-entries.ts';
import { collectCodeHighlights, prepareTableBlocks } from '#lib/server/code-highlights.ts';
import { getBlogPostsForLocale } from '#lib/blog/translations.ts';
import { localeFromParams } from '#lib/utils/locale-routing.ts';

export const entries = blogEntries;
export const prerender = entries().length > 0;

export async function load(
	{ params }: { params: { slug: string; lang?: string } },
	catalog: ContentCatalog = defaultCatalog,
) {
	const locale = localeFromParams(params);
	const post = catalog.blog.bySlug(params.slug);
	if (!post || !catalog.isAvailable({ kind: 'post', entity: post }, locale)) {
		error(404, 'Post not found');
	}

	const body = catalog.blog.bodyBySlug(params.slug);
	if (!body) error(404, 'Post body missing');

	const svgContent = catalog.blog.svgContent(post);
	const allPosts = catalog.blog.all();
	const text = extractText(body);
	const words = wordCount(text);
	const minutesToRead = readingTime(words);
	const headings = extractHeadings(body);
	const localePosts = getBlogPostsForLocale(allPosts, locale);
	const postIndex = localePosts.findIndex((candidate) => candidate.slug === post.slug) + 1;

	return {
		post,
		body,
		svgContent,
		readingTime: minutesToRead,
		wordCount: words,
		headings,
		postIndex,
		codeHighlights: await collectCodeHighlights([body]),
		preparedTables: prepareTableBlocks(body),
	};
}
