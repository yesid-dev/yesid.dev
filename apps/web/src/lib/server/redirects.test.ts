import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from '#lib/catalog/index.ts';
import { llmsFullTxt, llmsTxt } from '#lib/server/llms.ts';
import { blogEntries, ogBlogRows } from '#lib/server/prerender-entries.ts';
import { _buildSitemapEntries } from '../../routes/sitemap.xml/+server';
import { handle } from '../../hooks.server';
import { legacyRedirectLocation, resolveLegacyRedirect } from './redirects';

interface VercelRedirect {
	source: string;
	destination: string;
	statusCode: number;
}

const vercel = JSON.parse(
	readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'),
) as { redirects?: VercelRedirect[] };

function matchVercelRedirect(pathname: string): { destination: string; statusCode: number } | null {
	for (const rule of vercel.redirects ?? []) {
		const paramNames: string[] = [];
		const regexSource = rule.source
			.replace(/:([a-zA-Z]+)\(([^)]+)\)/g, (_m, name: string, group: string) => {
				paramNames.push(name);
				return `(${group})`;
			});
		const match = new RegExp(`^${regexSource}$`).exec(pathname);
		if (!match) continue;
		let destination = rule.destination;
		paramNames.forEach((name, idx) => {
			destination = destination.replace(`:${name}`, match[idx + 1] ?? '');
		});
		return { destination, statusCode: rule.statusCode };
	}
	return null;
}

const CASES: ReadonlyArray<readonly [string, string]> = [
	['/work', '/projects'],
	['/tech-stack', '/services'],
	['/fr/tech-stack', '/fr/services'],
	['/es/tech-stack', '/es/services'],
	['/projects/yesid-dev-design', '/projects/yesid-design'],
	['/fr/projects/yesid-dev-design', '/fr/projects/yesid-design'],
	['/es/projects/yesid-dev-design', '/es/projects/yesid-design'],
	['/services/internal-tooling', '/services/data-pipeline'],
	['/fr/services/internal-tooling', '/fr/services/data-pipeline'],
	['/es/services/internal-tooling', '/es/services/data-pipeline'],
	['/services/sql-development', '/services/database-engineering'],
	['/fr/services/sql-development', '/fr/services/database-engineering'],
	['/es/services/sql-development', '/es/services/database-engineering'],
	['/blog/one-brain-for-five-ai-tools-t3-code-and-notion', '/blog/one-brain-for-four-ai-tools-t3-code-and-notion'],
	['/fr/blog/one-brain-for-five-ai-tools-t3-code-and-notion', '/fr/blog/un-seul-cerveau-pour-quatre-outils-dia-t3-code-et-notion'],
	['/es/blog/one-brain-for-five-ai-tools-t3-code-and-notion', '/es/blog/un-solo-cerebro-para-cuatro-herramientas-de-ia-t3-code-y-notion'],
	['/blog/un-seul-cerveau-pour-cinq-outils-dia-t3-code-et-notion', '/blog/one-brain-for-four-ai-tools-t3-code-and-notion'],
	['/fr/blog/un-seul-cerveau-pour-cinq-outils-dia-t3-code-et-notion', '/fr/blog/un-seul-cerveau-pour-quatre-outils-dia-t3-code-et-notion'],
	['/es/blog/un-seul-cerveau-pour-cinq-outils-dia-t3-code-et-notion', '/es/blog/un-solo-cerebro-para-cuatro-herramientas-de-ia-t3-code-y-notion'],
	['/blog/un-solo-cerebro-para-cinco-herramientas-de-ia-t3-code-y-notion', '/blog/one-brain-for-four-ai-tools-t3-code-and-notion'],
	['/fr/blog/un-solo-cerebro-para-cinco-herramientas-de-ia-t3-code-y-notion', '/fr/blog/un-seul-cerveau-pour-quatre-outils-dia-t3-code-et-notion'],
	['/es/blog/un-solo-cerebro-para-cinco-herramientas-de-ia-t3-code-y-notion', '/es/blog/un-solo-cerebro-para-cuatro-herramientas-de-ia-t3-code-y-notion'],
];

describe('legacy URL redirects', () => {
	it.each(CASES)('%s -> %s with 301, edge cache, and vercel.json parity', async (from, expected) => {
		expect(legacyRedirectLocation(from)).toBe(expected);

		const res = resolveLegacyRedirect(from);
		expect(res).not.toBeNull();
		expect(res!.status).toBe(301);
		expect(res!.headers.get('location')).toBe(expected);
		expect(res!.headers.get('cache-control')).toBe('public, s-maxage=86400');

		expect(matchVercelRedirect(from)).toEqual({ destination: expected, statusCode: 301 });

		const hookRes = await handle({
			event: {
				request: new Request(`https://yesid.dev${from}`),
				url: new URL(`https://yesid.dev${from}`),
				locals: {},
			} as never,
			resolve: async () => new Response('should not resolve', { status: 500 }),
		});
		expect(hookRes.status).toBe(301);
		expect(hookRes.headers.get('location')).toBe(expected);
	});

	it('returns null for current non-legacy paths', () => {
		for (const path of ['/', '/about', '/projects', '/services/web-development', '/fr/blog']) {
			expect(resolveLegacyRedirect(path)).toBeNull();
			expect(matchVercelRedirect(path)).toBeNull();
		}
	});

	it('publishes renamed four AI tools translations and excludes legacy five-tools slugs from surfaces', () => {
		const posts = catalog.blog.all().filter(
			(post) => post.translationKey === 'one-brain-for-five-ai-tools-t3-code-and-notion',
		);
		expect(posts).toHaveLength(3);
		const sitemap = _buildSitemapEntries().join('');
		for (const post of posts) {
			const prefix = post.lang === 'en' ? '' : `/${post.lang}`;
			const url = `https://yesid.dev${prefix}/blog/${post.slug}`;
			expect(post.slug).not.toMatch(/five|cinq|cinco/);
			expect(catalog.blog.bodyBySlug(post.slug)).toBeTruthy();
			expect(blogEntries()).toContainEqual({ lang: post.lang === 'en' ? '' : post.lang, slug: post.slug });
			expect(ogBlogRows()).toContainEqual({ locale: post.lang, slug: post.slug });
			expect(sitemap).toContain(url);
			expect(llmsTxt()).toContain(url);
			expect(llmsFullTxt()).toContain(url);
		}
		for (const oldSlug of [
			'one-brain-for-five-ai-tools-t3-code-and-notion',
			'un-seul-cerveau-pour-cinq-outils-dia-t3-code-et-notion',
			'un-solo-cerebro-para-cinco-herramientas-de-ia-t3-code-y-notion',
		]) {
			expect(sitemap).not.toContain(`/blog/${oldSlug}`);
			expect(llmsTxt()).not.toContain(`/blog/${oldSlug}`);
			expect(llmsFullTxt()).not.toContain(`/blog/${oldSlug}`);
			expect(ogBlogRows().some((row) => row.slug === oldSlug)).toBe(false);
		}
	});
});
