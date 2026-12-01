import { describe, expect, it } from 'bun:test';
import {
	mkdtempSync,
	mkdirSync,
	rmSync,
	writeFileSync,
	unlinkSync,
	readFileSync,
	statSync,
	utimesSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../../fixtures/assets-manifest.json';
import { prepareMediaVariants, writeMediaVariants } from './media-variants';
import { createVariantReceipt, fileDigest, readVariantReceipt } from './variant-receipt';

describe('verified variant reuse', () => {
	it('reuses genuine original-fallback entries with zero writes and identical metadata', async () => {
		const root = fileURLToPath(new URL('../../../../', import.meta.url));
		const receipt = (await readVariantReceipt(root))!;
		const assets = manifest.assets.filter(({ legacyPath }) =>
			receipt.assets[legacyPath]?.data.variants.some(({ path }) => path === `/${legacyPath}`),
		);
		expect(assets.length).toBeGreaterThan(0);
		const input = { ...manifest, assets };
		const reused = await prepareMediaVariants(input, root, { receipt });
		expect(reused.writes).toEqual([]);
		for (const { legacyPath } of assets) {
			expect(reused.data[`/${legacyPath}`]).toEqual(receipt.assets[legacyPath]!.data);
		}
		// Spot-check one fallback asset against fresh encoding to verify parity.
		const sample = { ...manifest, assets: [assets[0]!] };
		const forced = await prepareMediaVariants(sample, root, { reuse: false });
		expect(reused.data[`/${assets[0]!.legacyPath}`]).toEqual(forced.data[`/${assets[0]!.legacyPath}`]);
		for (const { filePath, content } of forced.writes) {
			expect(Buffer.from(content)).toEqual(readFileSync(filePath));
		}
	});

	it('rejects malformed fallback entries (non-final fallback, wrong width, or mismatched outputs)', async () => {
		const root = fileURLToPath(new URL('../../../../', import.meta.url));
		const receipt = (await readVariantReceipt(root))!;
		const fallbackAsset = manifest.assets.find(({ legacyPath }) =>
			receipt.assets[legacyPath]?.data.variants.some(({ path }) => path === `/${legacyPath}`),
		)!;
		const legacyPath = fallbackAsset.legacyPath;
		const input = { ...manifest, assets: [{ legacyPath }] };
		const forced = await prepareMediaVariants(input, root, { reuse: false });

		const mutations = [
			// Fallback rung in non-final position.
			(entry: typeof receipt.assets[string]) => {
				entry.data.variants = [
					{ width: entry.data.variants[0]!.width, path: `/${legacyPath}` },
					...entry.data.variants.slice(1),
				];
			},
			// Fallback rung width does not match the ladder width at its index.
			(entry: typeof receipt.assets[string]) => {
				const last = entry.data.variants.at(-1)!;
				entry.data.variants = [...entry.data.variants.slice(0, -1), { ...last, width: 999 }];
			},
			// Extra output digest recorded for the fallback path itself.
			(entry: typeof receipt.assets[string]) => {
				entry.outputs[`/${legacyPath}`] = entry.sourceSha256;
			},
			// Missing output digest for a non-fallback rung.
			(entry: typeof receipt.assets[string]) => {
				const firstKey = Object.keys(entry.outputs)[0]!;
				delete entry.outputs[firstKey];
			},
		];

		for (const mutate of mutations) {
			const changed = structuredClone(receipt);
			mutate(changed.assets[legacyPath]!);
			const repaired = await prepareMediaVariants(input, root, { receipt: changed });
			expect(repaired.writes.length).toBeGreaterThan(0);
			expect(repaired).toEqual(forced);
		}
	});

	it('accepts pre-verified sourceDigests and regenerates on digest mismatch', async () => {
		const root = mkdtempSync(join(tmpdir(), 'variant-digests-'));
		const localManifest = { sourceRoot: 'static', assets: [{ legacyPath: 'sample.png' }] };
		try {
			mkdirSync(join(root, 'static'));
			const { default: sharp } = await import('sharp');
			await sharp({ create: { width: 300, height: 200, channels: 3, background: '#6644cc' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			const first = await prepareMediaVariants(localManifest, root);
			await writeMediaVariants(first);
			const receipt = await createVariantReceipt(localManifest, first, root);
			const digest = receipt.assets['sample.png']!.sourceSha256;

			const reused = await prepareMediaVariants(localManifest, root, {
				receipt,
				sourceDigests: new Map([['sample.png', digest]]),
			});
			expect(reused.writes).toEqual([]);
			expect(reused.data).toEqual(first.data);

			const mismatched = await prepareMediaVariants(localManifest, root, {
				receipt,
				sourceDigests: new Map([['sample.png', '0'.repeat(64)]]),
			});
			expect(mismatched.writes).toEqual(first.writes);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it('skips rewriting identical variant files in writeMediaVariants to preserve mtimes', async () => {
		const root = mkdtempSync(join(tmpdir(), 'variant-mtime-'));
		const localManifest = { sourceRoot: 'static', assets: [{ legacyPath: 'sample.png' }] };
		try {
			mkdirSync(join(root, 'static'));
			const { default: sharp } = await import('sharp');
			await sharp({ create: { width: 300, height: 200, channels: 3, background: '#6644cc' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			const first = await prepareMediaVariants(localManifest, root);
			await writeMediaVariants(first);

			const target = first.writes[0]!.filePath;
			const pinned = new Date('2020-01-01T00:00:00Z');
			utimesSync(target, pinned, pinned);
			const beforeMtime = statSync(target).mtimeMs;

			await writeMediaVariants(first);
			expect(statSync(target).mtimeMs).toBe(beforeMtime);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it('repairs receipt-only metadata and incomplete ladders', async () => {
		const root = mkdtempSync(join(tmpdir(), 'variant-metadata-'));
		const localManifest = { sourceRoot: 'static', assets: [{ legacyPath: 'sample.png' }] };
		try {
			mkdirSync(join(root, 'static'));
			const { default: sharp } = await import('sharp');
			await sharp({ create: { width: 300, height: 200, channels: 3, background: '#6644cc' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			const first = await prepareMediaVariants(localManifest, root);
			await writeMediaVariants(first);
			const receipt = await createVariantReceipt(localManifest, first, root);
			expect((await prepareMediaVariants(localManifest, root, { receipt })).writes).toEqual([]);
			for (const mutate of [
				(data: (typeof first.data)[string]) => {
					data.width = 9999;
					data.height = 1;
				},
				(data: (typeof first.data)[string]) => {
					data.variants[0]!.width = 999;
				},
				(data: (typeof first.data)[string]) => {
					data.variants = data.variants.slice(0, -1);
				},
				(data: (typeof first.data)[string]) => {
					data.variants = [];
				},
				(data: (typeof first.data)[string]) => {
					data.variants[0]!.path = '/other.webp';
				},
			]) {
				const changed = structuredClone(receipt);
				mutate(changed.assets['sample.png']!.data);
				const repaired = await prepareMediaVariants(localManifest, root, { receipt: changed });
				expect(repaired.data).toEqual(first.data);
				expect(repaired.writes).toEqual(first.writes);
			}
			// Even a matching digest cannot authorize wrong output geometry.
			const output = first.writes[0]!.filePath;
			await sharp({ create: { width: 240, height: 20, channels: 3, background: '#6644cc' } })
				.webp()
				.toFile(output);
			const changed = structuredClone(receipt);
			changed.assets['sample.png']!.outputs['/sample.w240.webp'] = await fileDigest(output);
			expect(
				(await prepareMediaVariants(localManifest, root, { receipt: changed })).writes,
			).toEqual(first.writes);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it('invalidates reuse when effective quality, effort or width ladder changes', async () => {
		const root = mkdtempSync(join(tmpdir(), 'variant-config-'));
		const localManifest = { sourceRoot: 'static', assets: [{ legacyPath: 'sample.png' }] };
		try {
			mkdirSync(join(root, 'static'));
			const { default: sharp } = await import('sharp');
			await sharp({ create: { width: 300, height: 200, channels: 3, background: '#6644cc' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			const first = await prepareMediaVariants(localManifest, root);
			await writeMediaVariants(first);
			const receipt = await createVariantReceipt(localManifest, first, root);
			for (const config of [
				{ widths: [240, 600, 1200, 1600], webp: { quality: 20, effort: 4 } },
				{ widths: [240, 600, 1200, 1600], webp: { quality: 82, effort: 6 } },
				{ widths: [120, 240, 600, 1200, 1600], webp: { quality: 82, effort: 4 } },
			]) {
				const changed = await prepareMediaVariants(localManifest, root, { receipt, config });
				const fresh = await prepareMediaVariants(localManifest, root, { reuse: false, config });
				expect(changed.writes.length).toBeGreaterThan(0);
				expect(changed).toEqual(fresh);
			}
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it('reuses identical outputs and repairs changed or missing outputs before reuse', async () => {
		const root = mkdtempSync(join(tmpdir(), 'variant-reuse-'));
		const localManifest = { sourceRoot: 'static', assets: [{ legacyPath: 'sample.png' }] };
		try {
			mkdirSync(join(root, 'static'));
			const { default: sharp } = await import('sharp');
			await sharp({ create: { width: 300, height: 200, channels: 3, background: '#6644cc' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			const first = await prepareMediaVariants(localManifest, root);
			await writeMediaVariants(first);
			const receipt = await createVariantReceipt(localManifest, first, root);
			const options = { receipt };
			const reused = await prepareMediaVariants(localManifest, root, options);
			expect(reused.data).toEqual(first.data);
			expect(reused.writes).toEqual([]);
			writeFileSync(first.writes[0]!.filePath, 'corrupt');
			const repaired = await prepareMediaVariants(localManifest, root, options);
			expect(repaired.writes).toEqual(first.writes);
			expect(readFileSync(first.writes[0]!.filePath, 'utf8')).toBe('corrupt');
			await writeMediaVariants(repaired);
			unlinkSync(first.writes[0]!.filePath);
			expect((await prepareMediaVariants(localManifest, root, options)).writes).toEqual(first.writes);
			await writeMediaVariants(first);
			const stale = { ...receipt, recipe: 'old encoder' };
			expect((await prepareMediaVariants(localManifest, root, { receipt: stale })).writes).toEqual(
				first.writes,
			);
			await sharp({ create: { width: 400, height: 200, channels: 3, background: '#cc4466' } })
				.png({ compressionLevel: 0 })
				.toFile(join(root, 'static/sample.png'));
			expect((await prepareMediaVariants(localManifest, root, options)).data['/sample.png']!.width).toBe(
				400,
			);
			unlinkSync(join(root, 'static/sample.png'));
			await expect(prepareMediaVariants(localManifest, root, options)).rejects.toThrow(
				'missing mirrored source',
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
