/**
 * The menu's groups: organises every visible navigation destination plus the site's services,
 * client projects, and own projects into up to five non-redundant columns for SiteHeader
 * `menuGroups`.
 *
 * Every visible destination lands in exactly one group: routes and actions are never lost,
 * reordered inside a group, or duplicated. Unknown destinations land in `explore` rather than
 * disappear, and project columns are capped so the menu stays scannable as the portfolio grows.
 */

import type { Locale, LocalizedString, NavLink } from '@repo/shared/types';
import { resolveLocale } from '#lib/utils/locale.ts';
import { localizeHref } from '#lib/utils/locale-routing.ts';
import { siteNavigationLabels } from '#lib/content/site-navigation-labels.ts';
import { menuItems } from '#lib/content/nav.ts';

export const CLIENT_LOGIN_URL = 'https://login.yesid.dev';

const MENU_GROUP_KEYS = [
	'services',
	'clientProjects',
	'myProjects',
	'explore',
	'connect',
] as const;
export type MenuGroupKey = (typeof MENU_GROUP_KEYS)[number];

/** Cap each project column so the 5-column menu stays scannable as the portfolio grows. */
export const MAX_MENU_PROJECTS = 5;

export interface MenuCatalogLink extends NavLink {
	readonly iconSrc?: string;
	readonly iconKey?: string;
}

export interface MenuGroup {
	key: MenuGroupKey;
	label: string;
	items: readonly MenuCatalogLink[];
	mobileCollapse?: 'collapsed' | 'expanded';
}

export interface MenuCatalogInput {
	readonly services?: readonly MenuCatalogLink[];
	readonly clientProjects?: readonly MenuCatalogLink[];
	readonly ownProjects?: readonly MenuCatalogLink[];
}

const SERVICES_HREFS: readonly string[] = ['/services'];
const PROJECTS_HREFS: readonly string[] = ['/projects'];
/** Opening a channel, including the client workspace. */
const CONNECT_HREFS: readonly string[] = [CLIENT_LOGIN_URL, '/contact'];

const GROUP_HEADINGS: Record<'services' | 'clientProjects' | 'myProjects', LocalizedString> = {
	services: { en: 'SERVICES', fr: 'SERVICES', es: 'SERVICIOS' },
	clientProjects: { en: 'CLIENT PROJECTS', fr: 'PROJETS CLIENTS', es: 'PROYECTOS DE CLIENTES' },
	myProjects: { en: 'MY PROJECTS', fr: 'MES PROJETS', es: 'MIS PROYECTOS' },
};

const ALL_SERVICES_LABEL: LocalizedString = {
	en: 'All services',
	fr: 'Tous les services',
	es: 'Todos los servicios',
};

const ALL_PROJECTS_LABEL: LocalizedString = {
	en: 'All projects',
	fr: 'Tous les projets',
	es: 'Todos los proyectos',
};

const hrefKey = (href: string): string => href.trim().replace(/\/+$/, '').toLowerCase();

/**
 * Builds an open-net favicon URL from a live project URL so any published client site resolves its
 * live icon without hardcoding theme or asset paths.
 */
export function clientFaviconUrl(liveUrl?: string): string | undefined {
	if (!liveUrl) return undefined;
	try {
		const parsed = new URL(liveUrl);
		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
		return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
	} catch {
		return undefined;
	}
}

/**
 * Computes whether a menu item is the current page. Listing roots (`/services`, `/projects`) match
 * only exact paths so their sibling detail links in the menu carry the sole `aria-current="page"`.
 */
export function isMenuItemCurrent(href: string, basePath: string): boolean {
	const normalizedHref = hrefKey(href) || '/';
	const normalizedPath = hrefKey(basePath) || '/';
	if (normalizedHref === '/' || normalizedHref === '/services' || normalizedHref === '/projects') {
		return normalizedPath === normalizedHref;
	}
	return normalizedPath === normalizedHref || normalizedPath.startsWith(`${normalizedHref}/`);
}

/**
 * Uniform uppercase localized headings for all five menu columns across desktop and mobile.
 */
export function menuGroupLabels(
	locale: Locale,
	items: readonly NavLink[] = menuItems,
): Record<MenuGroupKey, string> {
	const footer = siteNavigationLabels.footerChrome.footer;
	const servicesItem = items.find((item) => hrefKey(item.href) === '/services');
	const contact =
		items.find((item) => hrefKey(item.href) === '/contact') ??
		items.find((item) => hrefKey(item.href) === CLIENT_LOGIN_URL);
	return {
		services: resolveLocale(servicesItem?.label ?? GROUP_HEADINGS.services, locale).toLocaleUpperCase(locale),
		clientProjects: resolveLocale(GROUP_HEADINGS.clientProjects, locale),
		myProjects: resolveLocale(GROUP_HEADINGS.myProjects, locale),
		explore: resolveLocale(footer.exploreLabel, locale).toLocaleUpperCase(locale),
		connect: resolveLocale(contact?.label ?? footer.connectLabel, locale).toLocaleUpperCase(locale),
	};
}

/**
 * Groups visible menu destinations alongside catalog services and client/own projects into up to
 * five non-redundant columns. Catalog columns collapse by default on mobile (`< 768px`) while core
 * navigation (`explore`, `connect`) stays open for immediate scanning. Empty groups are omitted.
 */
export function groupMenuItems(
	items: readonly NavLink[],
	locale: Locale,
	catalog: MenuCatalogInput = {},
): MenuGroup[] {
	const serviceNav: NavLink[] = [];
	const projectNav: NavLink[] = [];
	const explore: NavLink[] = [];
	const connect: NavLink[] = [];
	for (const item of items) {
		const href = hrefKey(item.href);
		if (SERVICES_HREFS.includes(href)) serviceNav.push(item);
		else if (PROJECTS_HREFS.includes(href)) projectNav.push(item);
		else if (CONNECT_HREFS.includes(href)) connect.push(item);
		// Reading and any destination not named above land in Explore, never dropped.
		else explore.push(item);
	}

	const catalogServices = catalog.services ?? [];
	const servicesItems: MenuCatalogLink[] =
		catalogServices.length > 0
			? [
					...catalogServices,
					...serviceNav.map((item) => ({
						...item,
						label: ALL_SERVICES_LABEL,
					})),
				]
			: serviceNav;

	const clientProjects = (catalog.clientProjects ?? []).slice(0, MAX_MENU_PROJECTS);
	const ownProjects = (catalog.ownProjects ?? []).slice(0, MAX_MENU_PROJECTS);
	const hasCatalogProjects = clientProjects.length > 0 || ownProjects.length > 0;

	const myProjectsItems: MenuCatalogLink[] = hasCatalogProjects
		? [
				...ownProjects,
				...projectNav.map((item) => ({
					...item,
					label: ALL_PROJECTS_LABEL,
				})),
			]
		: [];

	// Without a project catalog (e.g. minimal fallback renders), keep /projects reachable in Explore.
	const exploreItems: MenuCatalogLink[] = hasCatalogProjects ? explore : [...projectNav, ...explore];

	const labels = menuGroupLabels(locale, items);
	const groups: MenuGroup[] = [
		{
			key: 'services',
			label: labels.services,
			items: servicesItems,
			...(catalogServices.length > 0 ? { mobileCollapse: 'collapsed' as const } : {}),
		},
		{
			key: 'clientProjects',
			label: labels.clientProjects,
			items: clientProjects,
			mobileCollapse: 'collapsed',
		},
		{
			key: 'myProjects',
			label: labels.myProjects,
			items: myProjectsItems,
			mobileCollapse: 'collapsed',
		},
		{ key: 'explore', label: labels.explore, items: exploreItems },
		{ key: 'connect', label: labels.connect, items: connect },
	];

	return groups.filter((group) => group.items.length > 0);
}

export function menuHref(href: string, locale: Locale): string {
	if (href.replace(/\/$/, '') === CLIENT_LOGIN_URL) return `${CLIENT_LOGIN_URL}/?lang=${locale}`;
	return localizeHref(href, locale);
}

/** Missing localized CMS labels stay absent instead of borrowing another language. */
export function visibleMenuItems<T extends NavLink>(items: readonly T[], locale: Locale): readonly T[] {
	return items.filter((item) => item.href.trim() && item.label[locale]?.trim());
}
