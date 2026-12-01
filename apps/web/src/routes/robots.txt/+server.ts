import { robotsTxt } from '@yesid/seo-kit/sitemap';
import type { RequestHandler } from './$types';
import { isProductionHostname, NOINDEX_POLICY } from '#lib/server/indexing.ts';
import { SITE_HOST } from '#lib/seo/site.ts';

// Stays on the lambda because host-based noindex depends on the request hostname.
export const prerender = false;

export const GET: RequestHandler = ({ url }) => {
	if (!isProductionHostname(url.hostname)) {
		return new Response(robotsTxt({ indexing: false }), {
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': 'no-store',
				'x-robots-tag': NOINDEX_POLICY,
			},
		});
	}

	const body = robotsTxt({
		indexing: true,
		sitemap: `${SITE_HOST}/sitemap.xml`,
		notes: ['AI crawlers: condensed, CMS-fresh site context', `${SITE_HOST}/llms.txt`, `${SITE_HOST}/llms-full.txt`],
	});
	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
		},
	});
};
