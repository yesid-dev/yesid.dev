import { describe, expect, it } from 'vitest';
import type { ErrorPageContent, NavLink } from '@repo/shared/types';
import {
	navLinks as staticNavLinks,
	menuItems as staticMenuItems,
	footerLinks as staticFooterLinks,
	errorPageContent as staticErrorPageContent,
} from '#lib/content/nav.ts';
import type { PageSeo } from '#lib/types.ts';
import { DEFAULT_LOCALE } from '#lib/utils/locale.ts';
import { load } from './+layout';

const fakeSeo: PageSeo = {
	title: { en: 'Custom route | yesid.dev' },
	description: { en: 'A practical page description long enough for the SEO schema to accept.' },
	canonical: 'https://yesid.dev/custom',
	ogType: 'website',
	noIndex: false,
};

const fakeHeaderLinks: readonly NavLink[] = [
	{ label: { en: 'Work' }, href: '/projects', priority: 1 },
];

const fakeErrorPage: ErrorPageContent = {
	label: { en: 'NOT FOUND' },
	heading: { en: 'Page not found' },
	description: { en: 'Try another route' },
	suggestions: [],
};

function fakeEvent(data: Record<string, unknown> = {}, pathname = '/') {
	return {
		data,
		url: new URL(`https://yesid.dev${pathname}`),
	} as unknown as Parameters<typeof load>[0];
}

async function runLoad(data: Record<string, unknown> = {}, pathname = '/') {
	const result = await load(fakeEvent(data, pathname));
	if (!result) throw new Error('expected layout load to return data');
	return result;
}

describe('+layout.ts load', () => {
	it('forwards seo, theme color, and slots from +layout.server.ts data', async () => {
		const result = await runLoad({
			seo: fakeSeo,
			themeColor: '#123456',
			headerLinks: fakeHeaderLinks,
			footerLinks: [],
			menuItems: [],
			errorPage: fakeErrorPage,
		});

		expect(result.seo).toEqual(fakeSeo);
		expect(result.themeColor).toBe('#123456');
		expect(result.headerLinks).toEqual(fakeHeaderLinks);
		expect(result.errorPage).toEqual(fakeErrorPage);
		expect(result.footerLinks).toEqual([]);
	});

	it('uses static fallbacks when server slots are missing', async () => {
		const result = await runLoad({ seo: fakeSeo, themeColor: '#123456' });

		expect(result.headerLinks).toEqual(staticNavLinks);
		expect(result.footerLinks).toEqual(staticFooterLinks);
		expect(result.footerServices).toEqual([]);
		expect(result.menuClientProjects).toEqual([]);
		expect(result.menuOwnProjects).toEqual([]);
		expect(result.menuItems).toEqual(staticMenuItems);
		expect(result.errorPage).toEqual(staticErrorPageContent);
	});

	it('falls back to static error SEO when server SEO is absent', async () => {
		const result = await runLoad();
		expect(result.seo?.noIndex).toBe(true);
		expect(result.themeColor).toMatch(/^#/);
	});

	it('forwards the server-derived locale and falls back to the URL locale', async () => {
		expect(DEFAULT_LOCALE).toBe('en');
		const withServer = await runLoad({ seo: fakeSeo, themeColor: '#123456', locale: 'fr' });
		expect(withServer.locale).toBe('fr');
		const fromUrl = await runLoad({}, '/fr/about');
		expect(fromUrl.locale).toBe('fr');
		const plain = await runLoad({}, '/about');
		expect(plain.locale).toBe('en');
	});
});
