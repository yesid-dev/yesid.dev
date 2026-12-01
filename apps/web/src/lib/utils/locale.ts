import type { Locale, LocalizedString } from '#lib/types.ts';

// English is the guaranteed fallback. Every LocalizedString must have 'en'.
export const DEFAULT_LOCALE: Locale = 'en';

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'fr', 'es'];

// Available locales control SEO alternates, canonical prefixes, sitemap variants, and switcher visibility.
export const AVAILABLE_LOCALES: readonly Locale[] = ['en', 'fr', 'es'];

/**
 * Type guard: is an arbitrary value one of the SUPPORTED_LOCALES?
 * Accepts null/undefined so query-param guards can pass searchParams directly.
 */
export function isSupportedLocale(value: string | null | undefined): value is Locale {
	return value != null && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

type LocalizedValue<T> = { en: T; fr?: T; es?: T };

/**
 * Returns the best available value for the requested locale, falling back to 'en'.
 * Empty or whitespace-only strings are treated as missing.
 */
export function resolveLocale(localizedString: LocalizedString, locale: Locale): string;
export function resolveLocale<T>(localizedValue: LocalizedValue<T>, locale: Locale): T;
export function resolveLocale<T>(
	localizedValue: LocalizedValue<T> | LocalizedString,
	locale: Locale,
): T | string {
	const value = (localizedValue as LocalizedValue<T>)[locale];
	if (value !== undefined && value !== null) {
		if (typeof value === 'string') {
			if ((value as string).trim() !== '') return value;
		} else {
			return value;
		}
	}
	return (localizedValue as LocalizedValue<T>).en;
}
