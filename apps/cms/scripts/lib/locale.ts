/**
 * Canonical localization, sorting, and relation-unwrapping transforms for the
 * export-fallbacks pipeline. Owns the sparse `{ en, fr?, es? }` contract
 * consumed by generated static content modules.
 */

import type { BlockEditorDoc, Locale, LocalizedBlockEditorDoc, LocalizedString } from '@repo/shared';

export type { LocalizedString };

const EXTRA_LOCALES = ['fr', 'es'] as const;

/**
 * Flattens a Directus `translations` array into a `LocalizedString { en, fr?, es? }`.
 * Empty or null values per locale are omitted.
 */
export function toLocalizedString<T extends { languages_code: string }>(
	translations: ReadonlyArray<T> | null | undefined,
	field: string,
	fallback: Locale = 'en',
): LocalizedString {
	const rows = translations ?? [];
	const byLocale = new Map<string, string>();
	for (const row of rows) {
		const value = (row as Record<string, unknown>)[field];
		if (typeof value === 'string' && value.length > 0) {
			byLocale.set(row.languages_code, value);
		}
	}
	const en = byLocale.get('en') ?? byLocale.get(fallback) ?? '';
	const result: LocalizedString = { en };
	for (const locale of EXTRA_LOCALES) {
		const value = byLocale.get(locale);
		if (value) result[locale] = value;
	}
	return result;
}

/** Locales whose translation row has Show on site switched off. */
export function switchedOffLocales(
	translations: ReadonlyArray<{ languages_code: string; show_on_site?: boolean | null }> | null | undefined,
): ReadonlySet<string> {
	return new Set(
		(translations ?? [])
			.filter((row) => row.show_on_site === false)
			.map((row) => row.languages_code),
	);
}

/** Drops rows of switched-off locales, so those locales fall back to English. */
export function withoutLocales<T extends { languages_code: string }>(
	rows: ReadonlyArray<T> | null | undefined,
	hidden: ReadonlySet<string>,
): T[] {
	return (rows ?? []).filter((row) => !hidden.has(row.languages_code));
}

/** LocalizedString or undefined, for optional fields. English is the fallback, so without it the field is absent. */
export function toLocalizedStringOrUndef<T extends { languages_code: string }>(
	translations: ReadonlyArray<T> | null | undefined,
	field: string,
): LocalizedString | undefined {
	const rows = translations ?? [];
	const english = rows.find((t) => t.languages_code === 'en') as Record<string, unknown> | undefined;
	const value = english?.[field];
	return typeof value === 'string' && value.trim() ? toLocalizedString(rows, field) : undefined;
}

/** LocalizedString or null, for fields whose null carries semantic meaning. */
export function toLocalizedStringNullable<T extends { languages_code: string }>(
	translations: ReadonlyArray<T> | null | undefined,
	field: string,
): LocalizedString | null {
	const rows = translations ?? [];
	const hasAny = rows.some((t) => {
		const v = (t as Record<string, unknown>)[field];
		return typeof v === 'string' && v.length > 0;
	});
	return hasAny ? toLocalizedString(rows, field) : null;
}

type LocalizedFieldMode = 'optional' | 'nullable';

export type LocalizedFieldEntry<Field extends string = string> =
	| Field
	| readonly [output: string, source: Field]
	| readonly [output: string, source: Field, mode: LocalizedFieldMode];

type ResultForLocalizedFieldEntry<Entry> = Entry extends string
	? { [Key in Entry]: LocalizedString }
	: Entry extends readonly [infer Output extends string, string, infer Mode]
		? Mode extends 'optional'
			? { [Key in Output]?: LocalizedString }
			: { [Key in Output]: LocalizedString | null }
		: Entry extends readonly [infer Output extends string, string]
			? { [Key in Output]: LocalizedString }
			: never;

type UnionToIntersection<Union> = (
	Union extends unknown ? (value: Union) => void : never
) extends (value: infer Intersection) => void
	? Intersection
	: never;

export type LocalizedFieldResult<Fields extends readonly LocalizedFieldEntry[]> = {
	[Key in keyof UnionToIntersection<ResultForLocalizedFieldEntry<Fields[number]>>]: UnionToIntersection<
		ResultForLocalizedFieldEntry<Fields[number]>
	>[Key];
};

/**
 * Interpret an ordered, typed map of localized columns. Strings keep the same
 * source/output name; tuples rename and can opt into absent-on-empty or null.
 */
export function toLocalizedFields<
	T extends { languages_code: string },
	const Fields extends readonly LocalizedFieldEntry<Extract<keyof T, string>>[],
>(
	translations: ReadonlyArray<T> | null | undefined,
	fields: Fields,
): LocalizedFieldResult<Fields> {
	const result: Record<string, LocalizedString | null> = {};

	for (const entry of fields) {
		const [output, source, mode] =
			typeof entry === 'string' ? [entry, entry, undefined] : entry;
		const value =
			mode === 'optional'
				? toLocalizedStringOrUndef(translations, source)
				: mode === 'nullable'
					? toLocalizedStringNullable(translations, source)
					: toLocalizedString(translations, source);
		if (value !== undefined) result[output] = value;
	}

	return result as LocalizedFieldResult<Fields>;
}

/** Per-index localized field reader passed to zipLocalizedArray mappers. */
export interface ZippedLocaleAccess<Item extends Record<string, unknown>> {
	/** Read a localized string field from the current index across en, fr, and es. */
	text(field: keyof Item & string, options?: { trim?: boolean }): LocalizedString;
	/** Read an optional localized string field; returns undefined when English is empty. */
	optionalText(field: keyof Item & string, options?: { trim?: boolean }): LocalizedString | undefined;
}

/**
 * Zip per-locale JSON repeater arrays by index, anchored on the English array
 * (or an optional fallback array when the English row omits the field).
 */
export function zipLocalizedArray<
	Row extends { languages_code: string },
	Item extends Record<string, unknown>,
	Result,
>(
	translations: ReadonlyArray<Row> | null | undefined,
	field: string,
	map: (enItem: Item, locales: ZippedLocaleAccess<Item>, index: number) => Result,
	fallbackEn?: ReadonlyArray<Item>,
): Result[] {
	const byLocale = new Map<string, ReadonlyArray<Item>>();
	for (const row of translations ?? []) {
		const list = (row as Record<string, unknown>)[field];
		if (Array.isArray(list)) {
			byLocale.set(row.languages_code, list as ReadonlyArray<Item>);
		}
	}
	const enList = byLocale.get('en') ?? fallbackEn ?? [];
	return enList.map((enItem, idx) => {
		const readField = (key: keyof Item & string, trim: boolean): LocalizedString => {
			const rawEn = str(enItem[key]);
			const result: LocalizedString = { en: trim ? rawEn.trim() : rawEn };
			for (const locale of EXTRA_LOCALES) {
				const item = byLocale.get(locale)?.[idx];
				const raw = item?.[key];
				if (typeof raw === 'string') {
					const value = trim ? raw.trim() : raw;
					if (value.length > 0) result[locale] = value;
				}
			}
			return result;
		};
		const locales: ZippedLocaleAccess<Item> = {
			text: (key, options) => readField(key, options?.trim === true),
			optionalText: (key, options) => {
				const value = readField(key, options?.trim === true);
				return value.en.length > 0 ? value : undefined;
			},
		};
		return map(enItem, locales, idx);
	});
}

/** A repeater or junction row carrying an optional `sort` order column. */
export interface SortableRow {
	sort?: number | null;
}

/**
 * Ascending comparator over a nullable `sort` column, treating a missing or null
 * `sort` as `0`. For null-last ordering with a deterministic tiebreak, use sortNullsLast.
 */
function bySort(a: SortableRow, b: SortableRow): number {
	return (a.sort ?? 0) - (b.sort ?? 0);
}

/** Sort rows by ascending `sort` (nulls last) with a deterministic string tiebreak. */
export function sortNullsLast<T extends SortableRow>(
	rows: readonly T[],
	tiebreak: (row: T) => string,
): T[] {
	return [...rows].sort((a, b) => {
		const sa = a.sort ?? Number.MAX_SAFE_INTEGER;
		const sb = b.sort ?? Number.MAX_SAFE_INTEGER;
		if (sa !== sb) return sa - sb;
		const ka = tiebreak(a);
		const kb = tiebreak(b);
		return ka < kb ? -1 : ka > kb ? 1 : 0;
	});
}

/**
 * Non-mutating sort by {@link bySort} followed by projection, normalizing
 * null or undefined inputs to an empty array.
 */
export function mapLocalizedRepeater<T extends SortableRow, R>(
	rows: ReadonlyArray<T> | null | undefined,
	project: (row: T) => R,
): R[] {
	return [...(rows ?? [])].sort(bySort).map(project);
}

/** Extract a non-empty string id from either a raw Directus FK string or an expanded `{ id }` object. */
export function unwrapRelationId(
	value: string | { id?: string | null } | null | undefined,
): string | null {
	if (!value) return null;
	if (typeof value === 'string') return value.length > 0 ? value : null;
	return typeof value.id === 'string' && value.id.length > 0 ? value.id : null;
}

/** Coerce an unknown value to a string, falling back to `''` for non-strings. */
export function str(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

/** A CMS link value, or the fallback when it is empty or blank. */
export function hrefOr(value: unknown, fallback: string): string {
	return typeof value === 'string' && value.trim() ? value : fallback;
}

/**
 * Compose a LocalizedBlockEditorDoc from translation rows whose `field` column
 * holds a BlockEditorDoc JSON value per locale. Required `en` falls back to an
 * empty single-paragraph doc when no English translation is present.
 */
export function toLocalizedBlockEditorDoc<T extends { languages_code: string }>(
	translations: ReadonlyArray<T> | null | undefined,
	field: string,
): LocalizedBlockEditorDoc {
	const rows = translations ?? [];
	const out: { en?: BlockEditorDoc; fr?: BlockEditorDoc; es?: BlockEditorDoc } = {};
	for (const row of rows) {
		const value = (row as Record<string, unknown>)[field];
		if (value !== null && typeof value === 'object' && 'blocks' in (value as object)) {
			const code = row.languages_code as 'en' | 'fr' | 'es';
			out[code] = value as BlockEditorDoc;
		}
	}
	if (!out.en) {
		out.en = {
			time: 0,
			version: '2.31.2',
			blocks: [{ id: 'p1', type: 'paragraph', data: { text: '' } }],
		};
	}
	return out as LocalizedBlockEditorDoc;
}
