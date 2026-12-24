import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import sharp from 'sharp';
import {
	AssetsManifestSchema,
	parseManifest,
} from '../scripts/lib/assets-manifest';
import { readCmsFixtureJson } from './helpers/cms-fixtures';

/**
 * Fixture shape assertion: `fixtures/assets-manifest.json` must parse against
 * the retained Zod schema. Drift is caught in CI before export or mirroring.
 *
 * Scope: repo-local. No network or Directus; reads the manifest and mirrors.
 */

function loadManifest() {
	return parseManifest(readCmsFixtureJson('assets-manifest.json'));
}

describe('fixtures/assets-manifest.json', () => {
	it('every sha256 matches the committed mirrored file bytes', () => {
		const manifest = loadManifest();
		const repoRoot = joinPath(import.meta.dir, '../../..');
		for (const entry of manifest.assets) {
			const bytes = readFileSync(joinPath(repoRoot, manifest.sourceRoot, entry.legacyPath));
			expect(entry.sha256, entry.legacyPath).toMatch(/^[0-9a-f]{64}$/);
			expect(createHash('sha256').update(bytes).digest('hex'), entry.legacyPath).toBe(entry.sha256!);
		}
	});

	it('parses against AssetsManifestSchema (no silent drift)', () => {
		expect(() => loadManifest()).not.toThrow();
	});

	it('declares at least one folder + at least one asset', () => {
		const m = loadManifest();
		expect(Object.keys(m.folders).length).toBeGreaterThan(0);
		expect(m.assets.length).toBeGreaterThan(0);
	});

	it('every legacyPath is unique (no duplicate upload attempts)', () => {
		const m = loadManifest();
		const paths = m.assets.map((a) => a.legacyPath);
		expect(new Set(paths).size).toBe(paths.length);
	});

	it('every title is non-empty + human-readable (not a raw filename)', () => {
		const m = loadManifest();
		for (const entry of m.assets) {
			expect(entry.title.length).toBeGreaterThan(3);
			// Heuristic: titles shouldn't look like raw filenames with extensions.
			expect(entry.title.endsWith('.webp')).toBe(false);
			expect(entry.title.endsWith('.png')).toBe(false);
			expect(entry.title.endsWith('.svg')).toBe(false);
		}
	});

	it('every description (alt text) is a full sentence (≥ 20 chars)', () => {
		const m = loadManifest();
		for (const entry of m.assets) {
			expect(entry.description.length).toBeGreaterThanOrEqual(20);
		}
	});

	it('sourceRoot points at apps/web/static (monorepo-aware)', () => {
		const m = loadManifest();
		expect(m.sourceRoot).toBe('apps/web/static');
	});

	it('keeps the assets that pages name by path', () => {
		const m = loadManifest();
		expect(m.assets.map((asset) => asset.legacyPath)).toEqual(
			expect.arrayContaining([
				'images/montreal-metro.svg',
				'images/about/headshot.webp',
				'images/about/languages/quebec.svg',
				'images/about/languages/canada.svg',
				'images/about/languages/colombia.svg',
				'og/routes/services.png',
				'og/routes/contact.png',
				'og/routes/about.png',
				'og/routes/projects.png',
			]),
		);
	});

	it('declares all 6 content folders (services/projects/blog/brand/about/og)', () => {
		const m = loadManifest();
		const expected = ['services', 'projects', 'blog', 'brand', 'about', 'og'].sort();
		expect(Object.keys(m.folders).sort()).toEqual(expected);
	});

	it('every legacyPath starts with "images/" or "og/" (full-path-from-static convention)', () => {
		const m = loadManifest();
		for (const entry of m.assets) {
			expect(entry.legacyPath.startsWith('images/') || entry.legacyPath.startsWith('og/')).toBe(
				true,
			);
		}
	});

	it('keeps the canonical portrait background transparent at every responsive size', async () => {
		const staticRoot = joinPath(import.meta.dir, '..', '..', 'web', 'static');
		for (const file of [
			'images/about/headshot.webp',
			'images/about/headshot.w240.webp',
			'images/about/headshot.w600.webp',
			'images/about/headshot.w800.webp',
		]) {
			const metadata = await sharp(joinPath(staticRoot, file)).metadata();
			expect(metadata.hasAlpha, file).toBe(true);
		}
	});
});

describe('AssetsManifestSchema: shape guards', () => {
	it('rejects a manifest with an empty assets array', () => {
		expect(() =>
			AssetsManifestSchema.parse({
				description: 'x',
				sourceRoot: 'static/images',
				folders: { about: 'x' },
				assets: [],
			}),
		).toThrow();
	});

	it('rejects an entry missing description / title', () => {
		expect(() =>
			AssetsManifestSchema.parse({
				description: 'x',
				sourceRoot: 'static/images',
				folders: { about: 'x' },
				assets: [
					{ legacyPath: 'a.webp', folder: 'about', title: 'T' },
				],
			}),
		).toThrow();
	});
});
