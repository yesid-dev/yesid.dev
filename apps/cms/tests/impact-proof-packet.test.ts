import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ImpactMetricSchema } from '@repo/shared/schemas';

const readJson = (path: string) => JSON.parse(readFileSync(resolve(import.meta.dir, path), 'utf8'));

const IMPACT_PROOF_FIELDS = [
	{ collection: 'projects_impact_metrics', field: 'source_url', kind: 'url' as const },
	{ collection: 'projects_impact_metrics', field: 'as_of', kind: 'date' as const },
	{ collection: 'services', field: 'impact_metric_source_url', kind: 'url' as const },
	{ collection: 'services', field: 'impact_metric_as_of', kind: 'date' as const },
];

const metric = { value: { en: '30 s' }, label: { en: 'synthetic test claim' } };
const urlCases: Array<[string, boolean]> = [
	['https://example.org', true],
	['HTTPS://example.org/proof?version=1#result', true],
	['https://docs.example.org:443/résultats', true],
	['https://example.org:65535/proof', true],
	['https://xn--bcher-kva.example/proof', true],
	['http://example.org', false],
	['javascript:alert(1)', false],
	['/relative', false],
	['https://user:secret@example.org', false],
	['https://user@example.org', false],
	['https://user%3Asecret@example.org', false],
	['https://', false],
	['https:///example.org', false],
	['https://example.org:65536', false],
	['https://example.org:invalid', false],
	['https://999.999.999.999', false],
	['https://[invalid]', false],
	['https://exa%mple.org', false],
	['https://example.org\\@evil.org', false],
	['https://example.org\n', false],
	[' https://example.org', false],
];

describe('impact proof snapshot contracts', () => {
	it('keeps all four impact proof fields nullable, optional, and localized across EN/FR/ES', () => {
		for (const { collection, field } of IMPACT_PROOF_FIELDS) {
			const snapshot = readJson(`../directus/snapshot/fields/${collection}/${field}.json`);
			expect(snapshot.schema.is_nullable).toBe(true);
			expect(snapshot.schema.default_value).toBeNull();
			expect(snapshot.meta.required).toBe(false);
			expect(snapshot.meta.translations.map((label: { language: string }) => label.language)).toEqual([
				'en-US',
				'fr-CA',
				'es-ES',
			]);
		}
	});

	for (const { collection, field } of IMPACT_PROOF_FIELDS.filter((f) => f.kind === 'url')) {
		const snapshot = readJson(`../directus/snapshot/fields/${collection}/${field}.json`);
		const branches = snapshot.meta.validation?._and?.[0]?._or;
		const pattern = branches?.[2]?.[field]?._regex ?? '';

		it(`${collection}.${field} uses the Directus _and/_or form and accepts both empty string and null`, () => {
			expect(snapshot.meta.validation).toEqual({
				_and: [
					{
						_or: [
							{ [field]: { _null: true } },
							{ [field]: { _eq: '' } },
							{ [field]: { _regex: expect.any(String) } },
						],
					},
				],
			});
			expect(pattern.length).toBeGreaterThan(0);
			for (const sourceUrl of [undefined, null, '']) {
				expect(
					ImpactMetricSchema.safeParse({ ...metric, ...(sourceUrl ? { sourceUrl } : {}) }).success,
				).toBe(true);
			}
		});

		it.each(urlCases)(
			`${collection}.${field} accepts %s = %s, and every accepted URL passes export`,
			(sourceUrl, accepted) => {
				const matches = new RegExp(pattern).test(sourceUrl);
				expect(matches).toBe(accepted);
				if (matches) expect(ImpactMetricSchema.safeParse({ ...metric, sourceUrl }).success).toBe(true);
			},
		);

		it(`${collection}.${field} resolves its validation message in every field locale`, () => {
			const translations: Array<{ key: string; language: string; value: string; _syncId: string }> =
				readJson('../directus/collections/translations.json');
			expect(snapshot.meta.validation_message).toBe('$t:impact_proof_source_invalid');
			for (const label of snapshot.meta.translations) {
				const message = translations.find(
					(row) => row.key === 'impact_proof_source_invalid' && row.language === label.language,
				);
				expect(message?.value).toMatch(/https:\/\//);
			}
		});
	}

	it('keeps the datetime interface on plain date columns whose emitted calendar dates pass export', () => {
		for (const { collection, field } of IMPACT_PROOF_FIELDS.filter((f) => f.kind === 'date')) {
			const snapshot = readJson(`../directus/snapshot/fields/${collection}/${field}.json`);
			expect(snapshot.type).toBe('date');
			expect(snapshot.meta.interface).toBe('datetime');
			for (const asOf of ['2024-02-29', '2026-11-04', '2026-12-31']) {
				expect(ImpactMetricSchema.safeParse({ ...metric, asOf }).success).toBe(true);
			}
			for (const asOf of ['2026-02-29', '2026-11-04T00:00:00Z']) {
				expect(ImpactMetricSchema.safeParse({ ...metric, asOf }).success).toBe(false);
			}
		}
	});
});
