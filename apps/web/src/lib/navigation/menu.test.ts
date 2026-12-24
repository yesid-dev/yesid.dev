import { describe, expect, it } from 'vitest';
import { menuItems } from '#lib/content/nav.ts';
import {
	clientFaviconUrl,
	groupMenuItems,
	isMenuItemCurrent,
	MAX_MENU_PROJECTS,
	menuGroupLabels,
	menuHref,
	CLIENT_LOGIN_URL,
	visibleMenuItems,
	type MenuCatalogLink,
} from './menu.ts';
import type { NavLink } from '@repo/shared/types';
import { resolveLocale } from '#lib/utils/locale.ts';

const all = visibleMenuItems(menuItems, 'en');

const sampleServices: readonly MenuCatalogLink[] = [
	{ href: '/services/web-development', label: { en: 'Websites & E-commerce', fr: 'Sites web et commerce en ligne', es: 'Sitios web y e-commerce' }, iconKey: 'service-web.svg', priority: 1 },
	{ href: '/services/data-pipeline', label: { en: 'Automation & AI', fr: 'Automatisation et IA', es: 'Automatización e IA' }, iconKey: 'service-pipeline.svg', priority: 1 },
];

const sampleClientProjects: readonly MenuCatalogLink[] = [
	{ href: '/projects/cafe-arona', label: { en: 'Café Arona', fr: 'Café Arona', es: 'Café Arona' }, iconSrc: clientFaviconUrl('https://cafearona.com'), priority: 1 },
	{ href: '/projects/vitreva', label: { en: 'Vitreva', fr: 'Vitreva', es: 'Vitreva' }, iconSrc: clientFaviconUrl('https://vitreva.ca'), priority: 1 },
];

const sampleOwnProjects: readonly MenuCatalogLink[] = [
	{ href: '/projects/transit-data-pipeline', label: { en: 'Transit', fr: 'Transit', es: 'Transit' }, iconKey: 'own-project', priority: 1 },
	{ href: '/projects/yesid-dev', label: { en: 'yesid.dev', fr: 'yesid.dev', es: 'yesid.dev' }, iconKey: 'own-project', priority: 1 },
];

describe('menu groups', () => {
	it('builds five non-redundant columns with catalog groups collapsed on mobile and core nav open', () => {
		const groups = groupMenuItems(all, 'en', {
			services: sampleServices,
			clientProjects: sampleClientProjects,
			ownProjects: sampleOwnProjects,
		});
		expect(groups.map((group) => group.key)).toEqual([
			'services',
			'clientProjects',
			'myProjects',
			'explore',
			'connect',
		]);
		expect(groups.map((group) => group.mobileCollapse)).toEqual([
			'collapsed',
			'collapsed',
			'collapsed',
			undefined,
			undefined,
		]);
		expect(groups.map((group) => group.items.map((item) => item.href))).toEqual([
			['/services/web-development', '/services/data-pipeline', '/services'],
			['/projects/cafe-arona', '/projects/vitreva'],
			['/projects/transit-data-pipeline', '/projects/yesid-dev', '/projects'],
			['/blog', '/about'],
			['https://login.yesid.dev', '/contact'],
		]);
		const hrefs = groups.flatMap((group) => group.items.map((item) => item.href));
		expect(new Set(hrefs).size).toBe(hrefs.length);
		for (const item of all) expect(hrefs).toContain(item.href);
	});

	it('gracefully falls back to three columns when no catalog items are passed', () => {
		const groups = groupMenuItems(all, 'en');
		expect(groups.map((group) => group.key)).toEqual(['services', 'explore', 'connect']);
		expect(groups.map((group) => group.items.map((item) => item.href))).toEqual([
			['/services'],
			['/projects', '/blog', '/about'],
			['https://login.yesid.dev', '/contact'],
		]);
		const hrefs = groups.flatMap((group) => group.items.map((item) => item.href));
		expect(hrefs).toHaveLength(all.length);
		expect(new Set(hrefs).size).toBe(all.length);
	});

	it('caps client and own project columns at MAX_MENU_PROJECTS plus All projects', () => {
		const manyProjects: MenuCatalogLink[] = Array.from({ length: MAX_MENU_PROJECTS + 3 }, (_, i) => ({
			href: `/projects/p-${i}`,
			label: { en: `Project ${i}` },
			priority: 1 as const,
		}));
		const groups = groupMenuItems(all, 'en', {
			clientProjects: manyProjects,
			ownProjects: manyProjects,
		});
		expect(groups.find((g) => g.key === 'clientProjects')!.items).toHaveLength(MAX_MENU_PROJECTS);
		expect(groups.find((g) => g.key === 'myProjects')!.items).toHaveLength(MAX_MENU_PROJECTS + 1);
	});

	it('heads all five groups with uniform uppercase localized names across EN, FR, and ES', () => {
		const contact = all.find((item) => item.href === '/contact')!;
		expect(menuGroupLabels('en')).toEqual({
			services: 'SERVICES',
			clientProjects: 'CLIENT PROJECTS',
			myProjects: 'MY PROJECTS',
			explore: 'EXPLORE',
			connect: resolveLocale(contact.label, 'en').toLocaleUpperCase('en'),
		});
		expect(menuGroupLabels('fr')).toEqual({
			services: 'SERVICES',
			clientProjects: 'PROJETS CLIENTS',
			myProjects: 'MES PROJETS',
			explore: 'EXPLORER',
			connect: resolveLocale(contact.label, 'fr').toLocaleUpperCase('fr'),
		});
		expect(menuGroupLabels('es')).toEqual({
			services: 'SERVICIOS',
			clientProjects: 'PROYECTOS DE CLIENTES',
			myProjects: 'MIS PROYECTOS',
			explore: 'EXPLORA',
			connect: resolveLocale(contact.label, 'es').toLocaleUpperCase('es'),
		});
		for (const locale of ['en', 'fr', 'es'] as const) {
			for (const label of Object.values(menuGroupLabels(locale))) {
				expect(label.trim()).not.toBe('');
				expect(label).toBe(label.toLocaleUpperCase(locale));
			}
		}
	});

	it('uses the client destination label uppercased when it is the only contact-group entry', () => {
		const login = all.find((item) => item.href === 'https://login.yesid.dev')!;
		for (const locale of ['en', 'fr', 'es'] as const) {
			expect(groupMenuItems([login], locale)[0]!.label).toBe(
				resolveLocale(login.label, locale).toLocaleUpperCase(locale),
			);
		}
	});

	it('labels every group in the requested locale', () => {
		for (const locale of ['fr', 'es'] as const) {
			const labels = groupMenuItems(all, locale, {
				services: sampleServices,
				clientProjects: sampleClientProjects,
				ownProjects: sampleOwnProjects,
			}).map((group) => group.label);
			expect(labels).toEqual([
				menuGroupLabels(locale).services,
				menuGroupLabels(locale).clientProjects,
				menuGroupLabels(locale).myProjects,
				menuGroupLabels(locale).explore,
				menuGroupLabels(locale).connect,
			]);
		}
	});

	it('keeps a destination it does not know yet in Explore instead of dropping it', () => {
		const future: NavLink = { href: '/talks', label: { en: 'Talks' }, priority: 1 };
		const groups = groupMenuItems([...all, future], 'en');
		expect(groups.find((group) => group.key === 'explore')!.items.map((item) => item.href)).toContain('/talks');
	});

	it('matches destinations with a trailing slash, as the menu links normalise it', () => {
		const slashed: NavLink = { href: '/services/', label: { en: 'Services' }, priority: 1 };
		expect(groupMenuItems([slashed], 'en')[0]).toMatchObject({ key: 'services' });
	});

	it('leaves out empty groups rather than showing a heading with nothing under it', () => {
		const contactOnly = all.filter((item) => item.href === '/contact');
		expect(groupMenuItems(contactOnly, 'en').map((group) => group.key)).toEqual(['connect']);
	});

	it('only groups what the locale shows, so a missing CMS label never becomes an empty row', () => {
		const items: readonly NavLink[] = [
			{ href: '/services', label: { en: 'Services', fr: 'Services' }, priority: 1 },
			{ href: '/blog', label: { en: 'Blog' }, priority: 1 },
		];
		expect(groupMenuItems(visibleMenuItems(items, 'fr'), 'fr').map((group) => group.items.length)).toEqual([1]);
		expect(groupMenuItems(visibleMenuItems(items, 'fr'), 'fr')[0]!.label).toBe('SERVICES');
	});

	it('marks only the exact detail or listing route as current inside the menu', () => {
		expect(isMenuItemCurrent('/projects', '/projects')).toBe(true);
		expect(isMenuItemCurrent('/projects', '/projects/cafe-arona')).toBe(false);
		expect(isMenuItemCurrent('/projects/cafe-arona', '/projects/cafe-arona')).toBe(true);
		expect(isMenuItemCurrent('/services', '/services')).toBe(true);
		expect(isMenuItemCurrent('/services', '/services/web-development')).toBe(false);
		expect(isMenuItemCurrent('/services/web-development', '/services/web-development')).toBe(true);
		expect(isMenuItemCurrent('/blog', '/blog/some-post')).toBe(true);
	});

	it('builds open-net favicon URLs from valid live URLs and ignores invalid ones', () => {
		expect(clientFaviconUrl('https://cafearona.com')).toBe(
			'https://www.google.com/s2/favicons?domain=cafearona.com&sz=64',
		);
		expect(clientFaviconUrl('https://vitreva.ca/fr')).toBe(
			'https://www.google.com/s2/favicons?domain=vitreva.ca&sz=64',
		);
		expect(clientFaviconUrl('javascript:alert(1)')).toBeUndefined();
		expect(clientFaviconUrl(undefined)).toBeUndefined();
	});
});

const item = { href: CLIENT_LOGIN_URL, priority: 2 as const, label: { en: 'Client login', fr: '', es: 'Acceso de clientes' } };
describe('CMS menu destinations', () => {
	it('passes only the locale hint to the login root', () => {
		for (const locale of ['en', 'fr', 'es'] as const) {
			expect(menuHref(CLIENT_LOGIN_URL, locale)).toBe(`${CLIENT_LOGIN_URL}/?lang=${locale}`);
		}
		expect(menuHref('/services', 'fr')).toBe('/fr/services');
		expect(menuHref('https://example.com', 'fr')).toBe('https://example.com');
	});
	it('hides untranslated and empty entries without a placeholder', () => {
		expect(visibleMenuItems([item], 'fr')).toEqual([]);
		expect(visibleMenuItems([{ ...item, href: '' }], 'en')).toEqual([]);
		expect(visibleMenuItems([item], 'en')).toEqual([item]);
	});
});
