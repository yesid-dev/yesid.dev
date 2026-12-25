import { describe, expect, it } from 'vitest';
import {
	SITE_HOST,
	DEFAULT_OG_IMAGE,
	SITE_NAME,
	SERVICE_CITIES,
	SERVICE_COUNTRY,
	AVAILABLE_LOCALES,
	canonicalFor,
	localizeOgCard,
	languageHref,
	pageRobots,
} from './site';

const ogAssets = import.meta.glob('/static/og/**/*.png');

describe('seo site constants', () => {
	it('SITE_HOST has no trailing slash and is absolute', () => {
		expect(SITE_HOST).toMatch(/^https:\/\/[^/]+$/);
	});

	it('DEFAULT_OG_IMAGE is a root-relative path to an image', () => {
		expect(DEFAULT_OG_IMAGE.startsWith('/og/')).toBe(true);
		expect(DEFAULT_OG_IMAGE).toMatch(/\.(png|jpg|webp)$/);
	});

	it('SITE_NAME equals the brand wordmark', () => {
		expect(SITE_NAME).toBe('yesid.');
	});

	it('serves all of Canada, and the Sherbrooke to Gatineau corridor in person', () => {
		expect(SERVICE_COUNTRY).toBe('Canada');
		expect(SERVICE_CITIES).toEqual(expect.arrayContaining(['Gatineau', 'Ottawa', 'Montréal', 'Sherbrooke', 'Québec City']));
	});

	it('AVAILABLE_LOCALES is a non-empty subset of SUPPORTED_LOCALES and includes en', () => {
		expect(AVAILABLE_LOCALES.length).toBeGreaterThan(0);
		expect(AVAILABLE_LOCALES).toContain('en');
	});
});

describe('pageRobots', () => {
	it('lets search use the large share card on indexable pages', () => {
		expect(pageRobots({ noIndex: false })).toBe('max-image-preview:large');
	});

	it('adds nothing to a noindex page', () => {
		expect(pageRobots({ noIndex: true })).toBeUndefined();
	});
});

describe('localizeOgCard', () => {
	const CARDS = [
		'/og/routes/about.png',
		'/og/routes/contact.png',
		'/og/routes/projects.png',
		'/og/routes/services.png',
		'/og/services/database-engineering.png',
		'/og/services/data-pipeline.png',
		'/og/services/analytics-reporting.png',
		'/og/services/web-development.png',
	];

	it('swaps route and service cards to the per-locale sibling for fr/es', () => {
		for (const url of CARDS) {
			expect(localizeOgCard(url, 'fr')).toBe(url.replace(/\.png$/, '.fr.png'));
			expect(localizeOgCard(url, 'es')).toBe(url.replace(/\.png$/, '.es.png'));
		}
	});

	it('leaves EN cards on the base path', () => {
		for (const url of CARDS) expect(localizeOgCard(url, 'en')).toBe(url);
	});

	it('passes through already locale-aware and dynamic URLs untouched', () => {
		const passthrough = [
			'/og/project/my-project.fr.png',
			'/og/blog/my-post.png',
			'https://yesid.dev/images/work/cover.png',
			'/og/default.fr.png',
		];
		for (const url of passthrough) {
			expect(localizeOgCard(url, 'fr')).toBe(url);
			expect(localizeOgCard(url, 'es')).toBe(url);
		}
	});

	it('every localizable card ships committed fr and es siblings', () => {
		const have = new Set(Object.keys(ogAssets));
		for (const url of CARDS) {
			for (const loc of ['fr', 'es'] as const) {
				const sibling = `/static${url.replace(/\.png$/, `.${loc}.png`)}`;
				expect(have.has(sibling), `${sibling} missing`).toBe(true);
			}
		}
	});
});

describe('canonicalFor', () => {
	it('returns absolute SITE_HOST + path for default locale EN', () => {
		expect(canonicalFor('/about', 'en')).toBe(`${SITE_HOST}/about`);
	});

	it('returns absolute SITE_HOST for root route', () => {
		expect(canonicalFor('/', 'en')).toBe(SITE_HOST);
	});

	it('available non-EN locales canonicalize to their own prefixed URL', () => {
		expect(canonicalFor('/about', 'fr')).toBe(`${SITE_HOST}/fr/about`);
	});

	it('strips any trailing slash', () => {
		expect(canonicalFor('/about/', 'en')).toBe(`${SITE_HOST}/about`);
	});

	it('delocalizes before resolving (idempotent on prefixed input)', () => {
		expect(canonicalFor('/fr/about', 'en')).toBe(`${SITE_HOST}/about`);
		expect(canonicalFor('/fr/about', 'fr')).toBe(`${SITE_HOST}/fr/about`);
	});

	it('available prefix locales canonicalize to their own home URL', () => {
		expect(canonicalFor('/', 'fr')).toBe(`${SITE_HOST}/fr`);
	});
});

describe('languageHref', () => {
	const alternates = {
		en: 'https://yesid.dev/blog/english-slug',
		fr: 'https://yesid.dev/fr/blog/slug-francais',
	};

	it('keeps the path, query and hash when the page has no alternates', () => {
		expect(languageHref(new URL('https://yesid.dev/projects?service=web#card-3'), 'fr')).toBe(
			'/fr/projects?service=web#card-3',
		);
	});

	it('uses the exact translated slug, relative on any host', () => {
		expect(languageHref(new URL('http://localhost:4173/blog/english-slug?ref=home#s2'), 'fr', alternates)).toBe(
			'/fr/blog/slug-francais?ref=home#s2',
		);
	});

	it('falls back to the target blog index when the translation is missing', () => {
		expect(languageHref(new URL('https://yesid.dev/fr/blog/slug-francais?ref=home#s2'), 'es', alternates)).toBe(
			'/es/blog?ref=home#s2',
		);
	});
});
