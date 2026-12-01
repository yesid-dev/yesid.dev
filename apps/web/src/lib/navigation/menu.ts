import type { Locale, NavLink } from '@repo/shared/types';
import { localizeHref } from '#lib/utils/locale-routing.ts';
import { CLIENT_LOGIN_URL } from './menu-groups.ts';

export {
	CLIENT_LOGIN_URL,
	groupMenuItems,
	groupMenuItems as getMenuGroups,
	isMenuItemCurrent,
	menuGroupLabels,
	clientFaviconUrl,
	MENU_GROUP_KEYS,
	MAX_MENU_PROJECTS,
	type MenuGroupKey,
	type MenuCatalogLink,
	type MenuGroup,
	type MenuCatalogInput,
} from './menu-groups.ts';

export function menuHref(href: string, locale: Locale): string {
	if (href.replace(/\/$/, '') === CLIENT_LOGIN_URL) return `${CLIENT_LOGIN_URL}/?lang=${locale}`;
	return localizeHref(href, locale);
}

/** Missing localized CMS labels stay absent instead of borrowing another language. */
export function visibleMenuItems<T extends NavLink>(items: readonly T[], locale: Locale): readonly T[] {
	return items.filter((item) => item.href.trim() && item.label[locale]?.trim());
}
