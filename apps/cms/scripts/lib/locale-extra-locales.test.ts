import { describe, expect, test } from 'bun:test';
import {
	sortNullsLast,
	str,
	toLocalizedString,
	toLocalizedStringNullable,
	toLocalizedStringOrUndef,
	unwrapRelationId,
	zipLocalizedArray,
} from './locale';

describe('ordered extra-locale transforms', () => {
	test('keeps en -> fr -> es order and sparse omission independent of row order', () => {
		const rows = [
			{ languages_code: 'es', label: 'Hola', missing: '' },
			{ languages_code: 'fr', label: '', missing: null },
			{ languages_code: 'en', label: 'Hello', missing: '' },
		];

		expect(JSON.stringify(toLocalizedString(rows, 'label'))).toBe('{"en":"Hello","es":"Hola"}');
		expect(toLocalizedStringOrUndef(rows, 'missing')).toBeUndefined();
		expect(
			toLocalizedStringOrUndef([{ languages_code: 'en', title: ' ' }, { languages_code: 'fr', title: 'Titre' }], 'title'),
		).toBeUndefined();
		expect(toLocalizedStringNullable(rows, 'missing')).toBeNull();
	});

	test('zips per-locale repeater arrays in en -> fr -> es order with sparse omission', () => {
		const rows = [
			{ languages_code: 'es', items: [{ label: 'Uno', credit: '  ' }, { label: '', credit: 'ES' }] },
			{ languages_code: 'fr', items: [{ label: 'Un', credit: ' FR ' }] },
			{ languages_code: 'en', items: [{ id: 'a', label: 'One', credit: ' EN ' }, { id: 'b', label: 'Two', credit: ' ' }] },
		];

		const zipped = zipLocalizedArray(rows, 'items', (en, loc) => {
			const credit = loc.optionalText('credit', { trim: true });
			return {
				id: str(en.id),
				label: loc.text('label'),
				...(credit ? { credit } : {}),
			};
		});

		expect(JSON.stringify(zipped)).toBe(
			'[{"id":"a","label":{"en":"One","fr":"Un","es":"Uno"},"credit":{"en":"EN","fr":"FR"}},{"id":"b","label":{"en":"Two"}}]',
		);
	});

	test('ignores unsupported locale rows while preserving the en-fr-es contract', () => {
		const rows = [
			{ languages_code: 'de', label: 'Hallo' },
			{ languages_code: 'es', label: 'Hola' },
			{ languages_code: 'fr', label: 'Bonjour' },
			{ languages_code: 'en', label: 'Hello' },
		];

		expect(toLocalizedString(rows, 'label')).toEqual({
			en: 'Hello',
			fr: 'Bonjour',
			es: 'Hola',
		});
	});
});

describe('sortNullsLast and unwrapRelationId', () => {
	test('orders ascending by sort with nulls last and deterministic string tiebreak', () => {
		const input = [
			{ id: 'b', sort: 2 },
			{ id: 'z', sort: null },
			{ id: 'a', sort: 2 },
			{ id: 'first', sort: 1 },
			{ id: 'y', sort: undefined },
		];
		expect(sortNullsLast(input, (row) => row.id).map((row) => row.id)).toEqual([
			'first',
			'a',
			'b',
			'y',
			'z',
		]);
		expect(input[0]!.id).toBe('b');
	});

	test('unwraps raw string ids and expanded relation objects', () => {
		expect(unwrapRelationId('abc')).toBe('abc');
		expect(unwrapRelationId({ id: 'def' })).toBe('def');
		expect(unwrapRelationId('')).toBeNull();
		expect(unwrapRelationId({ id: '' })).toBeNull();
		expect(unwrapRelationId({ id: null })).toBeNull();
		expect(unwrapRelationId(null)).toBeNull();
		expect(unwrapRelationId(undefined)).toBeNull();
	});
});
