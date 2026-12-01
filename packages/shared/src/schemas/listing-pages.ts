import { z } from 'zod';
import { LocalizedStringSchema } from './shared';

/** Editorial text for the two blog listings (/blog and /blog/personal). */
export const BlogPageContentSchema = z.object({
	heading: LocalizedStringSchema,
	intro: LocalizedStringSchema,
	personalHeading: LocalizedStringSchema,
	personalIntro: LocalizedStringSchema,
	/** Shown when the active filters match no posts. */
	emptyState: LocalizedStringSchema,
	/** Shown when a listing has no posts at all and no filters are active. */
	emptyStateNoPosts: LocalizedStringSchema,
});

/** Editorial text for the /projects listing page. */
export const ProjectsPageContentSchema = z.object({
	intro: LocalizedStringSchema,
	heading: LocalizedStringSchema,
	emptyState: LocalizedStringSchema,
	/** Shown when nothing is published at all; distinct from a filtered zero match. */
	emptyStateNoPosts: LocalizedStringSchema,
});

export type BlogPageContent = z.infer<typeof BlogPageContentSchema>;
export type ProjectsPageContent = z.infer<typeof ProjectsPageContentSchema>;
