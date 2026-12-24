import { describe, expect, it } from 'bun:test';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
	isRasterAsset,
	pickVariantWidths,
	prepareMediaVariants,
	variantPathFor,
	VARIANT_WIDTHS,
	writeMediaVariants,
} from './media-variants';
import { createVariantReceipt, reuseVariant } from './variant-receipt';

it('uses oriented JPEG geometry for encoding and receipt verification', async () => {
	const root = mkdtempSync(join(tmpdir(), 'oriented-media-'));
	const manifest = { sourceRoot: '.', assets: [{ legacyPath: 'portrait.jpg' }] };
	try {
		const { default: sharp } = await import('sharp');
		await sharp({ create: { width: 800, height: 600, channels: 3, background: 'red' } })
			.withMetadata({ orientation: 6 }).jpeg({ quality: 100 }).toFile(join(root, 'portrait.jpg'));
		const first = await prepareMediaVariants(manifest, root);
		expect(first.data['/portrait.jpg']).toMatchObject({ width: 600, height: 800 });
		expect(first.data['/portrait.jpg']!.variants.map(row => row.width)).toEqual([240, 600]);
		await writeMediaVariants(first);
		const receipt = await createVariantReceipt(manifest, first, root);
		expect(await reuseVariant(receipt, root, 'portrait.jpg')).toEqual(first.data['/portrait.jpg']);
		const stale = structuredClone(receipt);
		stale.assets['portrait.jpg']!.data.width = 800;
		stale.assets['portrait.jpg']!.data.height = 600;
		expect(await reuseVariant(stale, root, 'portrait.jpg')).toBeUndefined();
	} finally { rmSync(root, { recursive: true, force: true }); }
});

describe('media variant write boundary', () => {
	it('prepares encoded variants without writing until explicit commit', async () => {
		const repoRoot = mkdtempSync(join(tmpdir(), 'media-variants-'));
		const legacyPath = 'images/sample.png';
		const sourcePath = join(repoRoot, 'static', legacyPath);
		const firstVariantPath = join(repoRoot, 'static', variantPathFor(legacyPath, 240));

		try {
			mkdirSync(dirname(sourcePath), { recursive: true });
			const { default: sharp } = await import('sharp');
			await sharp({
				create: {
					width: 800,
					height: 600,
					channels: 4,
					background: '#6644cc',
				},
			})
				.png({ compressionLevel: 0 })
				.toFile(sourcePath);
			const secondPath = 'images/z.png';
			copyFileSync(sourcePath, join(repoRoot, 'static', secondPath));

			const prepared = await prepareMediaVariants(
				{ sourceRoot: 'static', assets: [{ legacyPath: secondPath }, { legacyPath }] },
				repoRoot,
			);

			expect(prepared.data[`/${legacyPath}`]?.variants.map((variant) => variant.width)).toEqual([240, 600, 800]);
			expect(Object.keys(prepared.data)).toEqual([`/${legacyPath}`, `/${secondPath}`]);
			expect(prepared.writes.map((variant) => variant.filePath)).toEqual([legacyPath, secondPath].flatMap((file) => [240, 600, 800].map((width) => join(repoRoot, 'static', variantPathFor(file, width)))));
			expect(existsSync(firstVariantPath)).toBe(false);

			await writeMediaVariants(prepared);
			expect(existsSync(firstVariantPath)).toBe(true);
		} finally {
			rmSync(repoRoot, { recursive: true, force: true });
		}
	});
});

describe('isRasterAsset', () => {
	it('accepts supported raster formats and rejects SVG', () => {
		expect(isRasterAsset('images/work/a.png')).toBe(true);
		expect(isRasterAsset('images/about/b.webp')).toBe(true);
		expect(isRasterAsset('images/c.JPG')).toBe(true);
		expect(isRasterAsset('images/flags/d.svg')).toBe(false);
		expect(isRasterAsset('images/e.gif')).toBe(true);
		expect(isRasterAsset('images/f.avif')).toBe(true);
	});
});

describe('pickVariantWidths', () => {
	it('caps a wide source at the top rung (no full-res webp of a 2482px screenshot)', () => {
		expect(pickVariantWidths(2482)).toEqual([240, 600, 1200, 1600]);
	});

	it('never upscales, only rungs below the intrinsic width, plus the intrinsic itself', () => {
		expect(pickVariantWidths(600)).toEqual([240, 600]);
		expect(pickVariantWidths(1222)).toEqual([240, 600, 1200, 1222]);
	});

	it('gives a tiny source exactly one full-size variant', () => {
		expect(pickVariantWidths(200)).toEqual([200]);
	});

	it('a source exactly on the top rung ends at the rung, not duplicated', () => {
		const top = 1600;
		expect(VARIANT_WIDTHS.at(-1)).toBe(top);
		expect(pickVariantWidths(top)).toEqual([240, 600, 1200, 1600]);
	});
});

describe('variantPathFor', () => {
	it('inserts .w<width> before a .webp extension', () => {
		expect(variantPathFor('images/about/headshot.webp', 240)).toBe(
			'images/about/headshot.w240.webp',
		);
	});

	it('replaces a png extension with .w<width>.webp', () => {
		expect(variantPathFor('images/work/yesid-dev-home.png', 600)).toBe(
			'images/work/yesid-dev-home.w600.webp',
		);
	});

	it('only touches the final extension (dotted directories stay intact)', () => {
		expect(variantPathFor('images/v2.0/shot.png', 240)).toBe('images/v2.0/shot.w240.webp');
	});
});
