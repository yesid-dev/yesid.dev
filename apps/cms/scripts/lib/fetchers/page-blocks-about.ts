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
import { migrationCopy, migrateLegacyExact } from './copy-migration';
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
	// Map only the captured legacy informal French wording; any other CMS wording wins untouched.
	identity.valueProp = migrateLegacyExact(
		identity.valueProp,
		{
			en: identity.valueProp.en,
			fr: "Moi, c'est Yesid : un gars de Montréal qui aime les systèmes clairs et les explications simples. Cette page reflète un peu qui je suis, explore à ta guise :)",
		},
		{
			en: identity.valueProp.en,
			fr: "Moi, c'est Yesid : un gars de Montréal qui aime les systèmes clairs et les explications simples. Cette page reflète un peu qui je suis, explorez à votre guise :)",
		},
	);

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
		conditions: {
			clear: migrationCopy(tr, 'block_about_content_translations', 'weather_clear'),
			partly: migrationCopy(tr, 'block_about_content_translations', 'weather_partly'),
			cloudy: migrationCopy(tr, 'block_about_content_translations', 'weather_cloudy'),
			showers: migrationCopy(tr, 'block_about_content_translations', 'weather_showers'),
			rain: migrationCopy(tr, 'block_about_content_translations', 'weather_rain'),
			storm: migrationCopy(tr, 'block_about_content_translations', 'weather_storm'),
			snow: migrationCopy(tr, 'block_about_content_translations', 'weather_snow'),
			mist: migrationCopy(tr, 'block_about_content_translations', 'weather_mist'),
			drizzle: migrationCopy(tr, 'block_about_content_translations', 'weather_drizzle'),
			light_snow: migrationCopy(tr, 'block_about_content_translations', 'weather_light_snow'),
			freezing_rain: migrationCopy(tr, 'block_about_content_translations', 'weather_freezing_rain'),
			fog: migrationCopy(tr, 'block_about_content_translations', 'weather_fog'),
			smoke: migrationCopy(tr, 'block_about_content_translations', 'weather_smoke'),
			haze: migrationCopy(tr, 'block_about_content_translations', 'weather_haze'),
			dust: migrationCopy(tr, 'block_about_content_translations', 'weather_dust'),
			sleet: migrationCopy(tr, 'block_about_content_translations', 'weather_sleet'),
		},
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
		cardHeadings: {
			weather: migrationCopy(tr, 'block_about_content_translations', 'weather_heading'),
			cta: migrationCopy(tr, 'block_about_content_translations', 'cta_heading'),
		},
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
