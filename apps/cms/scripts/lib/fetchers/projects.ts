/**
 * projects fetcher — reads `projects` with translations + sections + impact_metrics
 * + projects_services M2M. This module owns the build-time Project projection.
 *
 * Directus status (`draft`/`published`/`archived`) maps to legacy
 * `public`/`private`. CMS drafts are unpublished; the consumer's legacy WIP
 * presentation is not a publication state.
 */

import { readItems } from '@directus/sdk';
import { z } from 'zod';
import {
	mapLocalizedRepeater,
	switchedOffLocales,
	toLocalizedBlockEditorDoc,
	toLocalizedFields,
	toLocalizedStringOrUndef,
	withoutLocales,
} from '../locale';
import { migrationCopyFor } from './copy-migration';
import { projectCardLineFallback, projectSectionSummaryFallback } from './row-copy';
import {
	sanitizeDocTables,
	type BlockEditorDoc,
	type ImpactMetric,
	type LocalizedBlockEditorDoc,
	type LocalizedString,
	type Project,
	type ProjectSection,
	type ProjectStatus,
} from '@repo/shared';
import { ProjectSchema } from '@repo/shared/schemas';
import type { FetcherContext } from './types';

export interface DirectusProjectTranslation {
	languages_code: string;
	show_on_site?: boolean | null;
	title?: string | null;
	one_liner?: string | null;
	card_line?: string | null;
	description?: BlockEditorDoc | null;
}

export interface DirectusProjectSectionTranslation {
	languages_code: string;
	title?: string | null;
	content?: BlockEditorDoc | null;
	summary?: string | null;
}

export interface DirectusProjectSectionRow {
	id: number;
	sort: number | null;
	translations?: DirectusProjectSectionTranslation[];
}

export interface DirectusProjectImpactMetricTranslation {
	languages_code: string;
	label?: string | null;
}

export interface DirectusProjectImpactMetricRow {
	id: number;
	sort: number | null;
	value: string;
	before: string | null;
	source_url?: string | null;
	as_of?: string | null;
	translations?: DirectusProjectImpactMetricTranslation[];
}

export interface DirectusProjectsServicesRow {
	id: number;
	project_id: string;
	service_id: string;
}

export interface DirectusProject {
	id: string;
	status: 'draft' | 'published' | 'archived';
	kind?: 'client' | 'own' | null;
	sort: number | null;
	featured: boolean;
	hero_image: string | null;
	hero_image_light: string | null;
	hero_image_secondary: string | null;
	hero_image_secondary_light: string | null;
	repo_url: string | null;
	repo_private: boolean | null;
	live_url: string | null;
	docs_url: string | null;
	readme_url: string | null;
	location: string | null;
	environment: string | null;
	version: string | null;
	translations?: DirectusProjectTranslation[];
	sections?: DirectusProjectSectionRow[];
	impact_metrics?: DirectusProjectImpactMetricRow[];
	services?: DirectusProjectsServicesRow[];
	/** Normalized tech stack: M2M to tech_stack, ordered by junction `sort`.
	 *  Single source of truth (the old denormalized `stack` json was dropped). */
	tech_stack?: DirectusTechStackJunctionRow[];
}

/** tech_stack_projects junction row, expanded to the linked tech name. */
export interface DirectusTechStackJunctionRow {
	sort: number | null;
	tech_stack_id: { id: string; name: string } | null;
}

/** Tech names from the ordered M2M junction (single source of truth for stack). */
export function stackFromTechM2M(rows: DirectusTechStackJunctionRow[] | undefined): string[] {
	return mapLocalizedRepeater(rows, (j) => j.tech_stack_id?.name).filter(
		(n): n is string => !!n,
	);
}

export function statusFromDirectus(s: 'draft' | 'published' | 'archived'): ProjectStatus {
	switch (s) {
		case 'published':
			return 'public';
		case 'draft':
			return 'private';
		case 'archived':
			return 'private';
	}
}

/** English switched off hides the project in every language. */
export function isProjectShown(row: DirectusProject): boolean {
	return row.status === 'published' && !switchedOffLocales(row.translations).has('en');
}

/** Migration defaults obey the project's locale switches too. English-off hides the whole project. */
function withoutHiddenCopyLocales(
	copy: LocalizedString | undefined,
	hidden: ReadonlySet<string>,
): LocalizedString | undefined {
	if (!copy) return undefined;
	const visible = { ...copy };
	for (const locale of ['fr', 'es'] as const) {
		if (hidden.has(locale)) delete visible[locale];
	}
	return visible;
}

function sanitizeLocalizedDoc(doc: LocalizedBlockEditorDoc): LocalizedBlockEditorDoc {
	const clean = (entry: BlockEditorDoc): BlockEditorDoc =>
		Array.isArray(entry.blocks) ? sanitizeDocTables(entry) : entry;
	return {
		en: clean(doc.en),
		...(doc.fr ? { fr: clean(doc.fr) } : {}),
		...(doc.es ? { es: clean(doc.es) } : {}),
	};
}

/** Pure transform: DirectusProject -> Project. Switched-off languages fall back to English. */
export function toProject(row: DirectusProject): Project {
	const hidden = switchedOffLocales(row.translations);
	const translations = withoutLocales(row.translations, hidden);

	const sections: ProjectSection[] = mapLocalizedRepeater(row.sections, (s) => {
		const sectionTranslations = withoutLocales(s.translations, hidden);
		const summaryFallback = projectSectionSummaryFallback[String(s.id)];
		const summary = withoutHiddenCopyLocales(summaryFallback
			? migrationCopyFor(sectionTranslations, 'summary', summaryFallback)
			: toLocalizedStringOrUndef(sectionTranslations, 'summary'), hidden);
		return {
			...toLocalizedFields(sectionTranslations, ['title']),
			content: sanitizeLocalizedDoc(toLocalizedBlockEditorDoc(sectionTranslations, 'content')),
			...(summary ? { summary } : {}),
		};
	});

	const impactMetrics: ImpactMetric[] = mapLocalizedRepeater(row.impact_metrics, (m) => {
		const metric: ImpactMetric = {
			value: { en: m.value, fr: m.value, es: m.value },
			...toLocalizedFields(withoutLocales(m.translations, hidden), ['label']),
		};
		if (m.before) metric.before = m.before;
		if (m.source_url?.trim()) metric.sourceUrl = m.source_url.trim();
		if (m.as_of?.trim()) metric.asOf = m.as_of.trim();
		return metric;
	});

	const project: Project = {
		slug: row.id,
		...toLocalizedFields(translations, ['title', ['oneLiner', 'one_liner']]),
		description: sanitizeLocalizedDoc(toLocalizedBlockEditorDoc(translations, 'description')),
		stack: stackFromTechM2M(row.tech_stack),
		status: statusFromDirectus(row.status),
		kind: row.kind === 'client' ? 'client' : 'own',
		featured: row.featured,
		relatedServices: (row.services ?? []).map((j) => j.service_id),
		sections,
	};

	// DEV-28 G11.1: the card line belongs to the project's own translation rows.
	// Transit's approved sentence is its fallback; other projects only carry what
	// the CMS actually stores.
	const cardLineFallback = projectCardLineFallback[row.id];
	const cardLine = withoutHiddenCopyLocales(cardLineFallback
		? migrationCopyFor(translations, 'card_line', cardLineFallback)
		: toLocalizedStringOrUndef(translations, 'card_line'), hidden);
	if (cardLine) project.cardLine = cardLine;

	if (row.repo_url) project.repoUrl = row.repo_url;
	if (row.repo_private) project.repoPrivate = true;
	if (row.live_url) project.liveUrl = row.live_url;
	if (row.docs_url) project.docsUrl = row.docs_url;
	if (row.readme_url) project.readmeUrl = row.readme_url;
	if (row.hero_image) project.image = row.hero_image;
	if (row.hero_image_light) project.imageLight = row.hero_image_light;
	if (row.hero_image_secondary) project.imageSecondary = row.hero_image_secondary;
	if (row.hero_image_secondary_light) project.imageSecondaryLight = row.hero_image_secondary_light;
	if (row.location) project.location = row.location;
	if (row.environment) project.environment = row.environment;
	if (row.version) project.version = row.version;

	if (impactMetrics.length > 0) {
		project.impactMetrics = impactMetrics;
	}

	return project;
}

/** Fetch + validate all projects with nested children expanded. */
export async function fetchProjects({ client }: FetcherContext): Promise<readonly Project[]> {
	const rows = (await client.request(
		readItems('projects', {
			filter: { status: { _eq: 'published' } },
			fields: [
				'*',
				{ translations: ['*'] } as unknown as string,
				{ sections: ['id', 'sort', { translations: ['*'] }] } as unknown as string,
				// Wildcard keeps Publish compatible before the optional proof columns exist.
				{ impact_metrics: ['*', { translations: ['*'] }] } as unknown as string,
				{ services: ['id', 'project_id', 'service_id'] } as unknown as string,
				{ tech_stack: ['sort', { tech_stack_id: ['id', 'name'] }] } as unknown as string,
			],
			limit: -1,
		}),
	)) as unknown as DirectusProject[];

	return rows.filter(isProjectShown).map(toProject).map((project) => {
		try {
			return ProjectSchema.parse(project);
		} catch (error) {
			if (error instanceof z.ZodError) {
				throw new z.ZodError(error.issues.map((issue) => ({ ...issue, path: [project.slug, ...issue.path] })));
			}
			throw error;
		}
	});
}
