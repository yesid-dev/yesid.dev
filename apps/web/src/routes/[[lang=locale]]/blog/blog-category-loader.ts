// Shared server-load helper for /blog and /blog/personal.
// Plain .ts (no `+` prefix) so SvelteKit does not treat it as a route.
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { getBlogPostsForLocale } from '#lib/blog/translations.ts';
import { uniqueSorted } from '#lib/utils/collections.ts';
import type { BlogCategory, Locale } from '#lib/types.ts';

export function loadBlogCategory(
	category: BlogCategory,
	locale: Locale,
	catalog: ContentCatalog = defaultCatalog,
) {
	const categoryPosts = catalog.blog.byCategory(category);
	const blogPage = catalog.content.blogPage();
	const posts = getBlogPostsForLocale(categoryPosts, locale);
	const svgContents = catalog.blog.svgContentsForPosts(posts);
	const tags = uniqueSorted(posts.flatMap((post) => post.tags));
	const languages = uniqueSorted(posts.map((post) => post.lang)) as readonly Locale[];

	return { posts, tags, languages, svgContents, blogPage };
}
