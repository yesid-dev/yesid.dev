/**
 * Home-page block fetchers for the 7 blocks under pages('home'):
 * hero, manifesto, proof-reel, services-grid, about-intro, cta, closer.
 */

import { migrationCopy } from './copy-migration';
import {
	hrefOr,
	str,
	toLocalizedFields,
	toLocalizedString,
	zipLocalizedArray,
} from '../locale';
import { fetchBlockSingleton, type BlockRow } from './singleton';
import {
	HeroContentSchema,
	ManifestoContentSchema,
	ProofReelContentSchema,
	ServicesGridContentSchema,
	AboutIntroContentSchema,
	CtaContentSchema,
	CloserContentSchema,
	type HeroContent,
	type ManifestoContent,
	type ProofReelContent,
	type ServicesGridContent,
	type AboutIntroContent,
	type CtaContent,
	type CloserContent,
} from '@repo/shared';
import type { FetcherContext } from './types';

// ---------------------------------------------------------------------------
// block_hero
// ---------------------------------------------------------------------------

export function toHeroContent(raw: BlockRow): HeroContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	return {
		headline: toLocalizedFields(tr, [
			['line1', 'headline_line1'], ['line2', 'headline_line2'],
			['ariaSuffix', 'headline_aria_suffix'],
		]),
		...toLocalizedFields(tr, [
			'subheadline', 'subtitle',
			['ctaWork', 'cta_work'], ['ctaContact', 'cta_contact'],
		]),
		opening: {
			sentence: migrationCopy(tr, 'block_hero_translations', 'headline_sentence'),
			lead: migrationCopy(tr, 'block_hero_translations', 'lead'),
			ctaProject: migrationCopy(tr, 'block_hero_translations', 'cta_project'),
		},
		ctaWorkHref: hrefOr(raw.cta_work_href, '/projects'),
		scene: {
			name: migrationCopy(tr, 'block_hero_translations', 'scene_name'),
			open: migrationCopy(tr, 'block_hero_translations', 'scene_open'),
			close: migrationCopy(tr, 'block_hero_translations', 'scene_close'),
		},
		sqlPanel: {
			held: migrationCopy(tr, 'block_hero_translations', 'sql_status_held'),
			failure: migrationCopy(tr, 'block_hero_translations', 'sql_status_failure'),

			...toLocalizedFields(tr, [
				['prompt', 'sql_prompt'], ['liveLabel', 'sql_live_label'],
				['liveBadge', 'sql_live_badge'],
			]),
			columns: toLocalizedFields(tr, [
				['route', 'sql_col_route'], ['avgDelayS', 'sql_col_avg_delay'],
				['vehicles', 'sql_col_vehicles'],
			]),
			...toLocalizedFields(tr, [['metaTemplate', 'sql_meta_template']]),
			stamps: toLocalizedFields(tr, [
				['demo', 'stamp_demo'], ['refreshed', 'stamp_refreshed'], ['liveTemplate', 'stamp_live_template'],
			]),
		},
		refreshButton: toLocalizedFields(tr, [
			['label', 'refresh_label'], ['helper', 'refresh_helper'],
			['helperLive', 'refresh_helper_live'],
		]),
		heroAnim: toLocalizedFields(tr, [['scrollDown', 'scroll_down']]),
	};
}

export async function fetchHeroContent({ client }: FetcherContext): Promise<HeroContent> {
	const row = await fetchBlockSingleton(client, 'block_hero', 'fetchHeroContent/block_hero');
	return HeroContentSchema.parse(toHeroContent(row));
}

// ---------------------------------------------------------------------------
// block_manifesto
// ---------------------------------------------------------------------------

export function toManifestoContent(raw: BlockRow): ManifestoContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	const statement: ManifestoContent['statement'] = toLocalizedFields(tr, [
		['line1', 'statement_line1'], ['lineHuge', 'statement_line_huge'],
		['line3Part1', 'statement_line3_part1'], ['line3Highlight', 'statement_line3_highlight'],
		['line3Part2', 'statement_line3_part2'],
	]);
	const terminal: ManifestoContent['terminal'] = toLocalizedFields(tr, [
		['user', 'terminal_user'], ['command', 'terminal_command'],
	]);
	const edgeLeft: ManifestoContent['edgeLeft'] = toLocalizedFields(tr, [
		['sectionNumber', 'edge_left_section_number'], ['sectionName', 'edge_left_section_name'],
		['location', 'edge_left_location'],
	]);
	const edgeRight: ManifestoContent['edgeRight'] = toLocalizedFields(tr, [
		['lat', 'edge_right_lat'], ['lng', 'edge_right_lng'], ['src', 'edge_right_src'],
		['via', 'edge_right_via'], ['dst', 'edge_right_dst'], ['node', 'edge_right_node'],
		['status', 'edge_right_status'],
	]);
	const edgeBottom: ManifestoContent['edgeBottom'] = toLocalizedFields(tr, [
		['connected', 'edge_bottom_connected'], ['line', 'edge_bottom_line'],
		['url', 'edge_bottom_url'], ['version', 'edge_bottom_version'],
		['scrollHint', 'edge_bottom_scroll_hint'],
	]);
	const transit: ManifestoContent['transit'] = toLocalizedFields(tr, [
		['arrivalLabel', 'transit_arrival_label'], ['platformBadge', 'transit_platform_badge'],
		['directionBadge', 'transit_direction_badge'],
	]);
	const ticks = Array.isArray(raw.ticks) ? (raw.ticks as string[]) : [];

	const pills: ManifestoContent['pills'] = zipLocalizedArray(tr, 'pills', (enPill, loc) => ({
		label: loc.text('label'),
		serviceId: str(enPill.serviceId),
	}));

	const hiddenTransitLines: ManifestoContent['hiddenTransitLines'] = zipLocalizedArray(
		tr,
		'hidden_transit_lines',
		(enLine, loc) => ({
			name: loc.text('name'),
			color: str(enLine.color),
		}),
		Array.isArray(raw.hidden_transit_lines)
			? (raw.hidden_transit_lines as Array<Record<string, unknown>>)
			: undefined,
	);

	return {
		statement,
		terminal,
		pills,
		edgeLeft,
		edgeRight,
		edgeBottom,
		transit,
		ticks,
		hiddenTransitLines,
	};
}

export async function fetchManifestoContent({ client }: FetcherContext): Promise<ManifestoContent> {
	const row = await fetchBlockSingleton(
		client,
		'block_manifesto',
		'fetchManifestoContent/block_manifesto',
	);
	return ManifestoContentSchema.parse(toManifestoContent(row));
}

// ---------------------------------------------------------------------------
// block_proof_reel
// ---------------------------------------------------------------------------

export function toProofReelContent(raw: BlockRow): ProofReelContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	return {
		...toLocalizedFields(tr, [['viewAllLabel', 'view_all_label']]),
		viewAllHref: typeof raw.view_all_href === 'string' ? raw.view_all_href : '/work',
	};
}

export async function fetchProofReelContent({ client }: FetcherContext): Promise<ProofReelContent> {
	const row = await fetchBlockSingleton(
		client,
		'block_proof_reel',
		'fetchProofReelContent/block_proof_reel',
	);
	return ProofReelContentSchema.parse(toProofReelContent(row));
}

// ---------------------------------------------------------------------------
// block_services_grid
// ---------------------------------------------------------------------------

export function toServicesGridContent(raw: BlockRow): ServicesGridContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	return toLocalizedFields(tr, [
		['viewIllustrationAria', 'view_illustration_aria'],
		['viewAllLink', 'view_all_link'],
	]);
}

export async function fetchServicesGridContent({
	client,
}: FetcherContext): Promise<ServicesGridContent> {
	const row = await fetchBlockSingleton(
		client,
		'block_services_grid',
		'fetchServicesGridContent/block_services_grid',
	);
	return ServicesGridContentSchema.parse(toServicesGridContent(row));
}

// ---------------------------------------------------------------------------
// block_about_intro
// ---------------------------------------------------------------------------

export function toAboutIntroContent(raw: BlockRow): AboutIntroContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	return toLocalizedFields(tr, ['name', 'title', 'bio', ['moreLink', 'more_link']]);
}

export async function fetchAboutIntroContent({
	client,
}: FetcherContext): Promise<AboutIntroContent> {
	const row = await fetchBlockSingleton(
		client,
		'block_about_intro',
		'fetchAboutIntroContent/block_about_intro',
	);
	return AboutIntroContentSchema.parse(toAboutIntroContent(row));
}

// ---------------------------------------------------------------------------
// block_cta
// ---------------------------------------------------------------------------

export function toCtaContent(raw: BlockRow): CtaContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	return toLocalizedFields(tr, [
		'heading', 'subtitle', ['ctaContact', 'cta_contact'], ['ctaGithub', 'cta_github'],
	]);
}

export async function fetchCtaContent({ client }: FetcherContext): Promise<CtaContent> {
	const row = await fetchBlockSingleton(client, 'block_cta', 'fetchCtaContent/block_cta');
	return CtaContentSchema.parse(toCtaContent(row));
}

// ---------------------------------------------------------------------------
// block_closer
// ---------------------------------------------------------------------------

export function toCloserContent(raw: BlockRow): CloserContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;
	const rowGroup = (key: 'contact' | 'connect' | 'read' | 'about') => ({
		label: toLocalizedString(tr, `rows_${key}_label`),
		description: toLocalizedString(tr, `rows_${key}_description`),
		action: toLocalizedString(tr, `rows_${key}_action`),
	});
	const linkedRow = (key: 'contact' | 'read' | 'about', fallback: string) => ({
		...rowGroup(key),
		href: hrefOr(raw[`rows_${key}_href`], fallback),
	});
	return {
		cta: {
			...toLocalizedFields(tr, [['label', 'cta_label']]),
			href: typeof raw.cta_href === 'string' ? raw.cta_href : '/contact',
		},
		rows: {
			contact: linkedRow('contact', '/contact'),
			connect: rowGroup('connect'),
			read: linkedRow('read', '/blog'),
			about: linkedRow('about', '/about'),
		},
		...toLocalizedFields(tr, [['closingLabel', 'closing_label']]),
		terminal: toLocalizedFields(tr, [
			['title', 'terminal_title'], ['city', 'terminal_city'], ['encoding', 'terminal_encoding'],
			['destinationsLabel', 'terminal_destinations_label'],
			['prompt', 'terminal_prompt'],
		]),
	};
}

export async function fetchCloserContent({ client }: FetcherContext): Promise<CloserContent> {
	const row = await fetchBlockSingleton(client, 'block_closer', 'fetchCloserContent/block_closer');
	return CloserContentSchema.parse(toCloserContent(row));
}
