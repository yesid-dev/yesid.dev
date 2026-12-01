import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { z } from 'zod';
import { parseManifest } from '../scripts/lib/assets-manifest';
import { readCmsFixtureJson } from './helpers/cms-fixtures';

const ADMIN_CHROME_KEYS = ['brand/yesid-icon.svg', 'brand/yesid-wordmark.svg'];

const AssetsIdMapSchema = z.record(
	z.string().regex(/^(images|brand|og)\//),
	z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
);

function loadIdMap(): Record<string, string> {
	const path = joinPath(import.meta.dir, '..', '..', '..', 'packages', 'shared', 'fixtures', 'assets-id-map.json');
	return JSON.parse(readFileSync(path, 'utf8'));
}

describe('packages/shared/fixtures/assets-id-map.json', () => {
	it('parses against AssetsIdMapSchema', () => {
		expect(() => AssetsIdMapSchema.parse(loadIdMap())).not.toThrow();
	});

	it('maps every manifest asset plus admin chrome, and nothing else', () => {
		const manifestPaths = parseManifest(readCmsFixtureJson('assets-manifest.json')).assets.map(
			(asset) => asset.legacyPath,
		);
		expect(Object.keys(loadIdMap()).sort()).toEqual([...manifestPaths, ...ADMIN_CHROME_KEYS].sort());
	});

	it('keeps keys sorted alphabetically with unique UUID values', () => {
		const m = loadIdMap();
		const keys = Object.keys(m);
		expect(keys).toEqual([...keys].sort());
		const ids = Object.values(m);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('contains sentinel asset paths', () => {
		const m = loadIdMap();
		for (const key of [
			'images/montreal-metro.svg',
			'images/about/headshot.webp',
			'images/work/yesid-dev.png',
			'images/work/yesid-dev-home.png',
			'images/work/yesid-dev-case-study.png',
			'images/about/languages/quebec.svg',
			'images/about/languages/canada.svg',
			'images/about/languages/colombia.svg',
		]) {
			expect(m[key]).toMatch(/^[0-9a-f-]{36}$/);
		}
	});
});
