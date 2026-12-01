import type { LayoutLoad } from './$types';
import type { ErrorPageContent, NavLink } from '@repo/shared/types';
import { errorPageContent, footerLinks, menuItems, navLinks } from '#lib/content/nav.ts';
import { siteMeta } from '#lib/content/site-meta.ts';
import { STATIC_SITE_SEO_DEFAULTS } from '#lib/content/site-seo-defaults.ts';
import type { MenuCatalogLink } from '#lib/navigation/menu-groups.ts';
import { errorSeoFallback } from '#lib/seo/site.ts';
import type { Locale, PageSeo, SiteSeoDefaults } from '#lib/types.ts';
import { pathLocale } from '#lib/utils/locale-routing.ts';

interface LayoutServerSlots {
	headerLinks?: readonly NavLink[];
	footerLinks?: readonly NavLink[];
	footerServices?: readonly MenuCatalogLink[];
	menuClientProjects?: readonly MenuCatalogLink[];
	menuOwnProjects?: readonly MenuCatalogLink[];
	menuItems?: readonly NavLink[];
	errorPage?: ErrorPageContent;
	seo?: PageSeo;
	themeColor?: SiteSeoDefaults['themeColor'];
	locale?: Locale;
}

// Forward serialized server data during hydration; fill minimal static fallbacks only when
// server data is absent (error boundaries or CSR-only unit tests).
export const load: LayoutLoad = ({ data, url }) => {
	const serverData = (data ?? {}) as LayoutServerSlots;
	const locale = serverData.locale ?? pathLocale(url.pathname);

	return {
		headerLinks: serverData.headerLinks ?? navLinks,
		footerLinks: serverData.footerLinks ?? footerLinks,
		footerServices: serverData.footerServices ?? [],
		menuClientProjects: serverData.menuClientProjects ?? [],
		menuOwnProjects: serverData.menuOwnProjects ?? [],
		menuItems: serverData.menuItems ?? menuItems,
		errorPage: serverData.errorPage ?? errorPageContent,
		locale,
		seo:
			serverData.seo ??
			errorSeoFallback({
				locale,
				siteMeta,
				siteSeoDefaults: STATIC_SITE_SEO_DEFAULTS,
			}),
		themeColor: serverData.themeColor ?? STATIC_SITE_SEO_DEFAULTS.themeColor,
	};
};
