import { resolve } from 'node:path';
import { z } from 'zod';
import * as schemas from '@repo/shared/schemas';
import type { MediaVariantEntry, SiteMeta } from '@repo/shared';
import type { CompleteExportData, ExportData } from '../export-data';
import type { FetcherContext } from './fetchers/types';
import type { ExportDecl, ImportDecl, ModuleEmitConfig } from './emitters/emit-module';
import {
	checkProjects,
	checkServices,
	checkBlog,
	checkSitePages,
	checkSiteMeta,
	type Relations,
} from './validators/integrity';
import { fetchSiteMetaBundle } from './fetchers/site-meta';
import { fetchRouteSeoOverrides } from './fetchers/route-seo';
import { fetchMorphShapes } from './fetchers/morph-shapes';
import { fetchAllErrorPages } from './fetchers/error-pages';
import { fetchNavData } from './fetchers/nav';
import { fetchSitePages } from './fetchers/site-pages';
import { fetchLegalPages } from './fetchers/legal-pages';
import { fetchBlog } from './fetchers/blog-posts';
import { fetchServices } from './fetchers/services';
import { fetchProjects } from './fetchers/projects';
import { fetchSiteLabels } from './fetchers/site-labels';
import {
	fetchBlogPageContent,
	fetchProjectsPageContent,
} from './fetchers/page-blocks-simple';
import { fetchContactContent } from './fetchers/page-blocks-medium';
import {
	fetchHeroContent,
	fetchManifestoContent,
	fetchProofReelContent,
	fetchServicesGridContent,
	fetchAboutIntroContent,
	fetchCtaContent,
	fetchCloserContent,
} from './fetchers/page-blocks-home';
import { fetchAboutContent } from './fetchers/page-blocks-about';

export interface LiveExportContext extends FetcherContext {
	mediaAssets: () => Readonly<Record<string, string>>;
	mediaVariants: () => Promise<Readonly<Record<string, MediaVariantEntry>>>;
}

export interface ExportModuleOutput {
	fileName: `${string}.ts`;
	description: string;
	imports: readonly ImportDecl[];
	exports: readonly ExportDecl[];
}

function defineModule<S extends z.ZodRawShape>(
	name: string,
	schema: z.ZodObject<S>,
	fetch: (context: LiveExportContext) => Promise<z.output<z.ZodObject<S>>>,
	emit: (data: z.output<z.ZodObject<S>>) => readonly ExportModuleOutput[],
	files: readonly `${string}.ts`[],
	check?: (data: z.output<z.ZodObject<S>>, relations: Relations) => void,
	fetchKind: 'network' | 'local' = 'network',
) {
	return { name, schema, fetch, emit, files, check, fetchKind };
}

const typeImport = (from: string, ...symbols: string[]): ImportDecl => ({
	symbols,
	from,
	typeOnly: true,
});

const declaration = (name: string, typeName: string, value: unknown): ExportDecl => ({
	name,
	typeName,
	value,
});

function singleExportModule<Key extends string, S extends z.ZodTypeAny>(spec: {
	name: string;
	key: Key;
	schema: S;
	fetch: (context: LiveExportContext) => Promise<z.output<S>>;
	fileName: `${string}.ts`;
	description: string;
	exportName: string;
	typeName: string;
	importType?: readonly [from: string, ...symbols: string[]];
	check?: (data: Record<Key, z.output<S>>, relations: Relations) => void;
	fetchKind?: 'network' | 'local';
}) {
	const schema = z.object({ [spec.key]: spec.schema } as Record<Key, S>);
	return {
		name: spec.name,
		schema,
		fetch: async (context: LiveExportContext) =>
			({ [spec.key]: await spec.fetch(context) }) as z.output<typeof schema>,
		emit: (data: z.output<typeof schema>): readonly ExportModuleOutput[] => [
			{
				fileName: spec.fileName,
				description: spec.description,
				imports: spec.importType ? [typeImport(...spec.importType)] : [],
				exports: [
					declaration(
						spec.exportName,
						spec.typeName,
						(data as Record<Key, z.output<S>>)[spec.key],
					),
				],
			},
		],
		files: [spec.fileName] as readonly `${string}.ts`[],
		check: spec.check
			? (data: z.output<typeof schema>, relations: Relations) =>
					spec.check!(data as Record<Key, z.output<S>>, relations)
			: undefined,
		fetchKind: (spec.fetchKind ?? 'network') as 'network' | 'local',
	};
}

/** The owner phone is published only as the JSON-LD telephone. */
export function withoutOwnerPhone(siteMeta: SiteMeta): SiteMeta {
	if (!siteMeta.owner?.phone) return siteMeta;
	const { phone: _phone, ...owner } = siteMeta.owner;
	return { ...siteMeta, owner };
}

const HOME_EXPORTS = [
	['hero', 'heroContent', 'HeroContent'],
	['manifesto', 'manifestoContent', 'ManifestoContent'],
	['proofReel', 'proofReelContent', 'ProofReelContent'],
	['servicesGrid', 'servicesGridContent', 'ServicesGridContent'],
	['aboutIntro', 'aboutContent', 'AboutIntroContent'],
	['cta', 'ctaContent', 'CtaContent'],
	['closer', 'closerContent', 'CloserContent'],
] as const;

/** Fetch, schema, cross-entity checks, and emitted files have one owner per module. */
export const EXPORT_MODULES = [
	defineModule(
		'site-meta',
		z.object({
			siteMeta: schemas.SiteMetaSchema,
			siteSeoDefaults: schemas.SiteSeoDefaultsSchema,
		}),
		fetchSiteMetaBundle,
		(data) => [
			{
				fileName: 'site-meta.ts',
				description:
					'Site-wide brand identity (name, tagline, description, links, owner), without the owner phone.',
				imports: [typeImport('#lib/types.ts', 'SiteMeta')],
				exports: [declaration('siteMeta', 'SiteMeta', withoutOwnerPhone(data.siteMeta))],
			},
			{
				fileName: 'site-owner-phone.server.ts',
				description:
					'Owner phone for the JSON-LD telephone only. Server-only, so page data and browser code cannot import it.',
				imports: [],
				exports: [
					declaration('ownerPhone', 'string | null', data.siteMeta.owner?.phone ?? null),
				],
			},
			{
				fileName: 'site-seo-defaults.ts',
				description:
					'SEO defaults (defaultOgImage UUID, themeColor, defaultDescription) from the site_meta singleton.',
				imports: [typeImport('#lib/types.ts', 'SiteSeoDefaults')],
				exports: [
					declaration('STATIC_SITE_SEO_DEFAULTS', 'SiteSeoDefaults', data.siteSeoDefaults),
				],
			},
		],
		['site-meta.ts', 'site-owner-phone.server.ts', 'site-seo-defaults.ts'],
		checkSiteMeta,
	),
	singleExportModule({
		name: 'route-seo',
		key: 'routeSeo',
		schema: z.array(schemas.RouteSeoOverrideSchema).readonly(),
		fetch: fetchRouteSeoOverrides,
		fileName: 'route-seo.ts',
		description:
			'Published route_seo overrides for static route title, description, and OG image.',
		exportName: 'routeSeoOverrides',
		typeName: 'readonly RouteSeoOverride[]',
		importType: ['#lib/types.ts', 'RouteSeoOverride'],
	}),
	singleExportModule({
		name: 'media-assets',
		key: 'mediaAssets',
		schema: z.record(z.string(), z.string()),
		fetch: async (context) => context.mediaAssets(),
		fileName: 'media-assets.ts',
		description:
			'Directus media UUID to mirrored static asset path map. Generated from the CMS asset manifest.',
		exportName: 'mirroredMediaAssets',
		typeName: 'Readonly<Record<string, string>>',
		fetchKind: 'local',
	}),
	singleExportModule({
		name: 'media-variants',
		key: 'mediaVariants',
		schema: z.record(z.string(), schemas.MediaVariantEntrySchema),
		fetch: (context) => context.mediaVariants(),
		fileName: 'media-variants.ts',
		description:
			'Responsive webp variants of the mirrored raster assets, keyed by original static path (intrinsic width/height + ascending-width variant set).',
		exportName: 'mediaVariants',
		typeName: 'Readonly<Record<string, MediaVariantEntry>>',
		importType: ['#lib/types.ts', 'MediaVariantEntry'],
		fetchKind: 'local',
	}),
	singleExportModule({
		name: 'about-page',
		key: 'aboutPage',
		schema: schemas.AboutContentSchema,
		fetch: fetchAboutContent,
		fileName: 'about-page.ts',
		description: '/about page content (identity, metrics, methodology, testimonials, etc.).',
		exportName: 'aboutPageContent',
		typeName: 'AboutContent',
		importType: ['#lib/types.ts', 'AboutContent'],
	}),
	singleExportModule({
		name: 'contact-page',
		key: 'contactPage',
		schema: schemas.ContactContentSchema,
		fetch: fetchContactContent,
		fileName: 'contact-page.ts',
		description: '/contact page content (terminals, validation, success states).',
		exportName: 'contactContent',
		typeName: 'ContactContent',
		importType: ['#lib/types.ts', 'ContactContent'],
	}),
	defineModule(
		'site-content',
		z.object({
			hero: schemas.HeroContentSchema,
			manifesto: schemas.ManifestoContentSchema,
			proofReel: schemas.ProofReelContentSchema,
			servicesGrid: schemas.ServicesGridContentSchema,
			aboutIntro: schemas.AboutIntroContentSchema,
			cta: schemas.CtaContentSchema,
			closer: schemas.CloserContentSchema,
		}),
		async (context) => {
			const [hero, manifesto, proofReel, servicesGrid, aboutIntro, cta, closer] =
				await Promise.all([
					fetchHeroContent(context),
					fetchManifestoContent(context),
					fetchProofReelContent(context),
					fetchServicesGridContent(context),
					fetchAboutIntroContent(context),
					fetchCtaContent(context),
					fetchCloserContent(context),
				]);
			return { hero, manifesto, proofReel, servicesGrid, aboutIntro, cta, closer };
		},
		(data) => [
			{
				fileName: 'site-content.ts',
				description:
					'Home-page block content (hero, manifesto, proof reel, services grid, about teaser, CTA, closer).',
				imports: [
					typeImport(
						'#lib/types.ts',
						...new Set([
							...(data.hero.heroAnim ? ['HeroAnimContent'] : []),
							...HOME_EXPORTS.map(([, , typeName]) => typeName),
						]),
					),
				],
				exports: [
					...(data.hero.heroAnim
						? [declaration('heroAnimContent', 'HeroAnimContent', data.hero.heroAnim)]
						: []),
					...HOME_EXPORTS.map(([key, name, typeName]) => declaration(name, typeName, data[key])),
				],
			},
		],
		['site-content.ts'],
	),
	defineModule(
		'blog',
		z.object({
			blogPosts: z.array(schemas.BlogPostSchema).readonly(),
			blogBodies: z.record(z.string(), schemas.BlockEditorDocSchema),
		}),
		async (context) => {
			const { posts, bodies } = await fetchBlog(context);
			return { blogPosts: posts, blogBodies: bodies };
		},
		(data) => [
			{
				fileName: 'blog.ts',
				description: 'Blog posts (slugs, titles, excerpts, dates, tags, SVG illustration refs).',
				imports: [typeImport('#lib/types.ts', 'BlogPost')],
				exports: [declaration('blogPosts', 'readonly BlogPost[]', data.blogPosts)],
			},
			{
				fileName: 'blog-bodies.ts',
				description:
					'Block Editor body per published blog post, keyed by slug. Powers static blog.bodyBySlug and blog.html.',
				imports: [typeImport('#lib/types.ts', 'BlockEditorDoc')],
				exports: [
					declaration('blogBodies', 'Readonly<Record<string, BlockEditorDoc>>', data.blogBodies),
				],
			},
		],
		['blog.ts', 'blog-bodies.ts'],
		checkBlog,
	),
	singleExportModule({
		name: 'legal-pages',
		key: 'legalPages',
		schema: z.array(schemas.LegalPageSchema).readonly(),
		fetch: fetchLegalPages,
		fileName: 'legal-pages.ts',
		description: 'Legal pages: slug, title, and per-locale Block Editor body for /legal/[slug].',
		exportName: 'legalPages',
		typeName: 'readonly LegalPage[]',
		importType: ['#lib/types.ts', 'LegalPage'],
	}),
	singleExportModule({
		name: 'services',
		key: 'services',
		schema: z.array(schemas.ServiceSchema).readonly(),
		fetch: fetchServices,
		fileName: 'services.ts',
		description:
			'Services array (id, title, station, deliverables, sections, related projects).',
		exportName: 'services',
		typeName: 'readonly Service[]',
		importType: ['#lib/types.ts', 'Service'],
		check: checkServices,
	}),
	singleExportModule({
		name: 'projects',
		key: 'projects',
		schema: z.array(schemas.ProjectSchema).readonly(),
		fetch: fetchProjects,
		fileName: 'projects.ts',
		description:
			'Projects array (slugs, titles, oneLiners, descriptions, sections, impact metrics, stack, related services).',
		exportName: 'projects',
		typeName: 'readonly Project[]',
		importType: ['#lib/types.ts', 'Project'],
		check: checkProjects,
	}),
	defineModule(
		'nav',
		z.object({
			nav: z.object({
				navLinks: z.array(schemas.NavLinkSchema).readonly(),
				menuItems: z.array(schemas.MenuItemSchema).readonly(),
				footerLinks: z.array(schemas.NavLinkSchema).readonly(),
			}),
			errorPageFallback: schemas.ErrorPageContentSchema,
			errorPages: z.record(z.string(), schemas.ErrorPageContentSchema),
		}),
		async (context) => {
			const [nav, errorPages] = await Promise.all([
				fetchNavData(context),
				fetchAllErrorPages(context),
			]);
			const errorPageFallback = errorPages[0];
			if (!errorPageFallback) {
				throw new Error(
					'[nav] no error_pages row found with status_code=0 (status=published). Seed it.',
				);
			}
			return { nav, errorPageFallback, errorPages };
		},
		(data) => [
			{
				fileName: 'error-pages.ts',
				description:
					'All published error_pages rows keyed by status_code. Powers static content.errorPage(statusCode) per-code lookup.',
				imports: [typeImport('@repo/shared/types', 'ErrorPageContent')],
				exports: [
					declaration(
						'errorPagesById',
						'Readonly<Record<number, ErrorPageContent>>',
						data.errorPages,
					),
				],
			},
			{
				fileName: 'nav.ts',
				description:
					'Navigation links (header + menu + footer placements) and error page fallback.',
				imports: [
					typeImport('@repo/shared/types', 'NavLink', 'MenuItem', 'ErrorPageContent'),
				],
				exports: [
					declaration('navLinks', 'readonly NavLink[]', data.nav.navLinks),
					declaration('menuItems', 'readonly MenuItem[]', data.nav.menuItems),
					declaration('footerLinks', 'readonly NavLink[]', data.nav.footerLinks),
					declaration('errorPageContent', 'ErrorPageContent', data.errorPageFallback),
				],
			},
		],
		['error-pages.ts', 'nav.ts'],
	),
	singleExportModule({
		name: 'site-pages',
		key: 'sitePages',
		schema: z.array(schemas.SitePageSchema).readonly(),
		fetch: fetchSitePages,
		fileName: 'site-pages.ts',
		description:
			'Published site_pages registry rows (path, type, title). Published rows only; absence hides a route across gate, sitemap, and nav cascade.',
		exportName: 'sitePages',
		typeName: 'readonly SitePage[]',
		importType: ['#lib/types.ts', 'SitePage'],
		check: checkSitePages,
	}),
	defineModule(
		'site-labels',
		z.object({ siteLabels: schemas.SiteLabelsSchema }),
		async (context) => ({ siteLabels: await fetchSiteLabels(context) }),
		(data) => {
			const { navChrome, footerChrome, ...pageLabels } = data.siteLabels;
			return [
				{
					fileName: 'site-page-labels.ts',
					description: 'Page UI microcopy, loaded independently of persistent navigation.',
					imports: [typeImport('#lib/types.ts', 'SiteLabels')],
					exports: [
						declaration(
							'sitePageLabels',
							"Omit<SiteLabels, 'navChrome' | 'footerChrome'>",
							pageLabels,
						),
					],
				},
				{
					fileName: 'site-navigation-labels.ts',
					description:
						'Shared navigation, footer and error recovery microcopy for the persistent shell.',
					imports: [typeImport('#lib/types.ts', 'SiteLabels')],
					exports: [
						declaration(
							'siteNavigationLabels',
							"Pick<SiteLabels, 'navChrome' | 'footerChrome'>",
							{ navChrome, footerChrome },
						),
						declaration(
							'siteErrorLabels',
							"Pick<SiteLabels['ui'], 'errorSuggestionsLabel' | 'errorStatusNote' | 'errorSignLabel'>",
							{
								errorSuggestionsLabel: data.siteLabels.ui.errorSuggestionsLabel,
								errorStatusNote: data.siteLabels.ui.errorStatusNote,
								errorSignLabel: data.siteLabels.ui.errorSignLabel,
							},
						),
					],
				},
				{
					fileName: 'site-labels.ts',
					description: 'Complete site UI microcopy assembled without duplicating navigation values.',
					imports: [
						typeImport('#lib/types.ts', 'SiteLabels'),
						{ symbols: ['sitePageLabels'], from: './site-page-labels.ts' },
						{ symbols: ['siteNavigationLabels'], from: './site-navigation-labels.ts' },
					],
					exports: [
						{
							name: 'siteLabels',
							typeName: 'SiteLabels',
							spread: ['sitePageLabels', 'siteNavigationLabels'],
						},
					],
				},
			];
		},
		['site-page-labels.ts', 'site-navigation-labels.ts', 'site-labels.ts'],
	),
	singleExportModule({
		name: 'blog-page',
		key: 'blogPage',
		schema: schemas.BlogPageContentSchema,
		fetch: fetchBlogPageContent,
		fileName: 'blog-page.ts',
		description: '/blog page editorial headings, intros, and empty states.',
		exportName: 'blogPageContent',
		typeName: 'BlogPageContent',
		importType: ['@repo/shared', 'BlogPageContent'],
	}),
	singleExportModule({
		name: 'projects-page',
		key: 'projectsPage',
		schema: schemas.ProjectsPageContentSchema,
		fetch: fetchProjectsPageContent,
		fileName: 'projects-page.ts',
		description: '/projects page editorial heading, intro, and empty states.',
		exportName: 'projectsPageContent',
		typeName: 'ProjectsPageContent',
		importType: ['@repo/shared', 'ProjectsPageContent'],
	}),
	singleExportModule({
		name: 'morph-shapes',
		key: 'morphShapes',
		schema: z.array(schemas.MorphShapeSchema).readonly(),
		fetch: fetchMorphShapes,
		fileName: 'morph-shapes.ts',
		description: 'Geometric morph-target library (id, label, path, viewbox, sort).',
		exportName: 'morphShapes',
		typeName: 'readonly MorphShape[]',
		importType: ['#lib/types.ts', 'MorphShape'],
	}),
] as const;

export { EXPORTED_MODULE_FILES } from './export-manifest';

/** Output inventory derived from the module definitions. */
export function buildEmitConfigs(
	data: ExportData,
	contentDir: string,
): readonly ModuleEmitConfig[] {
	const missing = EXPORT_MODULES.flatMap((module) =>
		Object.keys(module.schema.shape),
	).filter((key) => data[key as keyof ExportData] === undefined);
	if (missing.length) {
		throw new Error(`incomplete CMS export data; missing: ${missing.join(', ')}`);
	}
	return EXPORT_MODULES.flatMap((module) =>
		module.emit(data as CompleteExportData),
	).map(({ fileName, ...config }) => ({
		filePath: resolve(contentDir, fileName),
		...config,
	}));
}
