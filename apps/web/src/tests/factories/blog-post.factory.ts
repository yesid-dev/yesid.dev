import type { BlogPost } from '#lib/types.ts';
import { createFactory } from './_factory';

export const blogPostFactory = createFactory<BlogPost>((seq) => ({
	translationKey: `post-key-${seq}`,
	slug: `blog-post-${seq}`,
	title: `Blog post title ${seq}`,
	excerpt: `Practical excerpt for blog post ${seq}.`,
	date: '2025-01-15',
	dateModified: '2025-02-01',
	lang: 'en',
	category: 'professional',
	tags: ['engineering', `topic-${seq}`],
	animation: 'draw',
	svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
	seoTitle: `Blog SEO title ${seq}`,
	seoDescription:
		'A practical technical note with enough detail for search snippets, share previews, and structured article metadata.',
	coverImage: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
	coverImageAlt: `Cover image description ${seq}`,
	url: `/blog/blog-post-${seq}`,
	external: false,
}));
