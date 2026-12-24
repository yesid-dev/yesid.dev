import { describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { mirroredImages, STATIC_ROOT, verifyMirrors } from './mirrored-images';

describe('committed images', () => {
	it('match their recorded bytes and map each Directus file once', () => {
		const mirrors = verifyMirrors();
		expect(Object.keys(mirrors)).toHaveLength(mirroredImages.length);
		expect(new Set(Object.values(mirrors)).size).toBe(mirroredImages.length);
	});

	it('include the images that pages name by path', () => {
		expect(mirroredImages.map(({ path }) => path)).toEqual(expect.arrayContaining([
			'images/montreal-metro.svg',
			'images/about/headshot.webp',
			'images/about/languages/quebec.svg',
			'images/about/languages/canada.svg',
			'images/about/languages/colombia.svg',
			'og/routes/services.png',
			'og/routes/contact.png',
			'og/routes/about.png',
			'og/routes/projects.png',
		]));
	});

	it('keep the portrait background transparent at every size', async () => {
		for (const file of ['headshot.webp', 'headshot.w240.webp', 'headshot.w600.webp', 'headshot.w800.webp']) {
			expect((await sharp(join(STATIC_ROOT, 'images/about', file)).metadata()).hasAlpha, file).toBe(true);
		}
	});

	it('stop the export when a file is missing or its bytes changed', () => {
		const root = mkdtempSync(join(tmpdir(), 'mirrors-'));
		const cover = { path: 'images/cover.png', id: '12345678-1234-4234-8234-123456789abc', sha256: '2c8648d103e3dd7ad87660da0f126a1443b6d21ac1bd3ec000c5e24e2373a90c' };
		try {
			expect(() => verifyMirrors([cover], root)).toThrow('missing mirrored file(s): images/cover.png');
			mkdirSync(join(root, 'images'));
			writeFileSync(join(root, 'images/cover.png'), 'image-bytes');
			expect(verifyMirrors([cover], root)).toEqual({ [cover.id]: '/images/cover.png' });
			writeFileSync(join(root, 'images/cover.png'), 'changed-bytes');
			expect(() => verifyMirrors([cover], root)).toThrow('sha256 mismatch for mirrored file(s): images/cover.png');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
