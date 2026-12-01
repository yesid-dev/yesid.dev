/**
 * about-page block fetcher: block_about_content + normalized about_languages.
 */

import { readItems } from '@directus/sdk';
import {
	mapLocalizedRepeater,
	str,
	toLocalizedFields,
	unwrapRelationId,
	zipLocalizedArray,
} from '../locale';
import { AboutContentSchema, type LocalizedString, type AboutContent } from '@repo/shared';
import { fetchBlockSingleton, type BlockRow } from './singleton';
import type { FetcherContext } from './types';

export interface DirectusAboutLanguageTranslation {
	languages_code: string;
	label?: string | null;
}

export interface DirectusAboutLanguageRow {
	id: string;
	status?: string | null;
	sort?: number | null;
	image?: string | { id?: string | null } | null;
	translations?: DirectusAboutLanguageTranslation[];
}

export function toAboutLanguages(
	rows: readonly DirectusAboutLanguageRow[],
): AboutContent['languages'] {
	return mapLocalizedRepeater(rows, (row) => ({
		id: row.id,
		...toLocalizedFields(row.translations ?? [], ['label']),
		image: unwrapRelationId(row.image) ?? '',
	})).filter((row) => row.id.length > 0 && row.label.en.length > 0 && row.image.length > 0);
}

/** Parent rows own line order and colour; a blank locale keeps the shared text. */
function ctaLineText(
	shared: unknown,
	index: number,
	translations: ReadonlyArray<Record<string, unknown>>,
): LocalizedString {
	const fallback = str(shared);
	const text: LocalizedString = { en: fallback, fr: fallback, es: fallback };
	for (const row of translations) {
		const locale = row.languages_code;
		if (locale !== 'en' && locale !== 'fr' && locale !== 'es') continue;
		const line: unknown = Array.isArray(row.cta_lines) ? row.cta_lines[index] : undefined;
		if (!line || typeof line !== 'object' || !('text' in line)) continue;
		if (typeof line.text === 'string' && line.text.trim()) text[locale] = line.text;
	}
	return text;
}

export function toAboutContent(
	raw: BlockRow,
	languages: AboutContent['languages'] = [],
): AboutContent {
	const tr = (raw.translations ?? []) as ReadonlyArray<
		Record<string, unknown> & { languages_code: string }
	>;

	const polaroids = zipLocalizedArray(tr, 'polaroids', (enPol, loc) => ({
		src: str(enPol.src),
		alt: loc.text('alt'),
		caption: loc.text('caption'),
		rotate: typeof enPol.rotate === 'number' ? enPol.rotate : 0,
	}));

	const identity: AboutContent['identity'] = {
		...toLocalizedFields(tr, [
			['name', 'identity_name'],
			['title', 'identity_title'],
			['valueProp', 'identity_value_prop'],
		]),
		headshot: str(raw.headshot),
		polaroids,
	};

	const metrics: AboutContent['metrics'] = zipLocalizedArray(tr, 'metrics', (enM, loc) => ({
		value: str(enM.value),
		label: loc.text('label'),
		...(typeof enM.icon === 'string' && enM.icon.length > 0 ? { icon: enM.icon } : {}),
	}));

	const methodology: AboutContent['methodology'] = zipLocalizedArray(
		tr,
		'methodology',
		(enS, loc) => ({
			id: str(enS.id),
			label: loc.text('label'),
			description: loc.text('description'),
		}),
	);

	const testimonials: AboutContent['testimonials'] = zipLocalizedArray(
		tr,
		'testimonials',
		(enT, loc) => ({
			quote: loc.text('quote'),
			author: str(enT.author),
			role: loc.text('role'),
		}),
	);

	const education: AboutContent['education'] = zipLocalizedArray(tr, 'education', (enE, loc) => ({
		school: loc.text('school'),
		program: loc.text('program'),
		icon: enE.icon === 'bishops' ? 'bishops' : 'champlain',
	}));

	const interests: AboutContent['interests'] = zipLocalizedArray(tr, 'interests', (enI, loc) => {
		const credit = loc.optionalText('credit', { trim: true });
		return {
			id: str(enI.id),
			label: loc.text('label'),
			image: str(enI.image),
			...(credit ? { credit } : {}),
		};
	});

	const weather: AboutContent['weather'] = {
		...toLocalizedFields(tr, [['city', 'weather_city']]),
		enabled: raw.weather_enabled === true,
		conditions: toLocalizedFields(tr, [
			['clear', 'weather_clear'],
			['partly', 'weather_partly'],
			['cloudy', 'weather_cloudy'],
			['showers', 'weather_showers'],
			['rain', 'weather_rain'],
			['storm', 'weather_storm'],
			['snow', 'weather_snow'],
			['mist', 'weather_mist'],
			['drizzle', 'weather_drizzle'],
			['light_snow', 'weather_light_snow'],
			['freezing_rain', 'weather_freezing_rain'],
			['fog', 'weather_fog'],
			['smoke', 'weather_smoke'],
			['haze', 'weather_haze'],
			['dust', 'weather_dust'],
			['sleet', 'weather_sleet'],
		]),
	};

	const rawCtaLines = Array.isArray(raw.cta_lines)
		? (raw.cta_lines as Array<Record<string, unknown>>)
		: [];
	const cta: AboutContent['cta'] = {
		command: str(raw.cta_command),
		lines: rawCtaLines.map((l, index) => ({
			text: ctaLineText(l.text, index, tr),
			color: (l.color as 'orange' | 'muted' | 'accent') ?? 'muted',
		})),
		...toLocalizedFields(tr, [['buttonLabel', 'cta_button_label']]),
		buttonHref: str(raw.cta_button_href),
	};

	const stopLabels: AboutContent['stopLabels'] = toLocalizedFields(tr, [
		['identity', 'stop_identity'],
		['metrics', 'stop_metrics'],
		['testimonials', 'stop_testimonials'],
		['process', 'stop_process'],
		['stack', 'stop_stack'],
		['clients', 'stop_clients'],
		['interests', 'stop_interests'],
		['snapshots', 'stop_snapshots'],
		['location', 'stop_location'],
		['next', 'stop_next'],
	]);
	const labels: AboutContent['labels'] = toLocalizedFields(tr, [
		['polaroidPrevAria', 'label_polaroid_prev_aria'],
		['polaroidNextAria', 'label_polaroid_next_aria'],
		['testimonialsCarouselAria', 'label_testimonials_carousel_aria'],
		['testimonialsTabNavAria', 'label_testimonials_tab_nav_aria'],
		['testimonialsPrevAria', 'label_testimonials_prev_aria'],
		['testimonialsNextAria', 'label_testimonials_next_aria'],
		['testimonialSlideAria', 'label_testimonial_slide_aria'],
		['showTestimonialAria', 'label_show_testimonial_aria'],
	]);

	return {
		identity,
		metrics,
		methodology,
		testimonials,
		languages,
		education,
		interests,
		weather,
		cta,
		cardHeadings: toLocalizedFields(tr, [
			['weather', 'weather_heading'],
			['cta', 'cta_heading'],
		]),
		stopLabels,
		labels,
	};
}

export async function fetchAboutContent({ client }: FetcherContext): Promise<AboutContent> {
	const [row, languageRows] = await Promise.all([
		fetchBlockSingleton<BlockRow>(
			client,
			'block_about_content',
			'fetchAboutContent/block_about_content',
		),
		client.request(
			readItems('about_languages', {
				fields: [
					'id',
					'status',
					'sort',
					'image',
					{ translations: ['languages_code', 'label'] },
				] as unknown as string[],
				filter: { status: { _eq: 'published' } },
				sort: ['sort'],
				limit: -1,
			}),
		),
	]);
	const languages = toAboutLanguages(languageRows as unknown as DirectusAboutLanguageRow[]);
	return AboutContentSchema.parse(toAboutContent(row, languages));
}
