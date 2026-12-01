// One row of the `site_pages` registry.
// A row's presence in the emitted registry (published rows only) is the
// availability signal consumed by the route gate, sitemap, and nav cascade.

import { z } from 'zod';
import { LocalizedStringSchema } from './shared';

// 'listing': has detail child routes (/services/[id], /blog/[slug], ...).
// 'freeform': standalone editorial page (/about, ...).
// 'system': structural page the site cannot run without (e.g. '/').
const SitePageTypeSchema = z.enum(['freeform', 'listing', 'system']);

export const SitePageSchema = z.object({
	/** Absolute route path, no trailing slash (except '/'), e.g. '/blog/personal'. */
	path: z.string().regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/, {
		message: 'SitePage.path must be an absolute, lowercase, slash-separated route path',
	}),
	type: SitePageTypeSchema,
	/** Page title (en required; fr/es filled from CMS translations). */
	title: LocalizedStringSchema,
});

export type SitePageType = z.infer<typeof SitePageTypeSchema>;
export type SitePage = z.infer<typeof SitePageSchema>;
