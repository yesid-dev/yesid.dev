/**
 * Responsive WebP variant generation for mirrored raster assets.
 *
 * Variants are written next to committed originals under apps/web/static using
 * `<basename>.w<width>.webp`, and their metadata is emitted into media-variants.ts
 * so the web asset helper can compose srcset, width, and height statically.
 */

import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { MediaVariantEntry, MediaVariantSource } from '@repo/shared';
import {
	VARIANT_CONFIG,
	pickVariantWidths,
	variantPathFor,
	type VariantConfig,
} from './variant-config';
export { pickVariantWidths, variantPathFor } from './variant-config';
import {
	readVariantReceipt,
	reuseVariant,
	variantRecipe,
	type VariantReceipt,
} from './variant-receipt';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '../../../..');

/** Preset widths plus lightbox rung, in ascending order. */
export const VARIANT_WIDTHS = VARIANT_CONFIG.widths;

const RASTER_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']);

export interface MediaVariantsManifestInput {
	sourceRoot: string;
	assets: readonly { legacyPath: string }[];
}

export interface PreparedMediaVariants {
	data: Readonly<Record<string, MediaVariantEntry>>;
	writes: readonly {
		filePath: string;
		content: Uint8Array;
	}[];
}

export interface PrepareMediaVariantsOptions {
	reuse?: boolean;
	receipt?: VariantReceipt;
	config?: VariantConfig;
	/** Pre-verified SHA-256 hex digests keyed by legacyPath to avoid double-hashing sources. */
	sourceDigests?: ReadonlyMap<string, string>;
}

export function isRasterAsset(legacyPath: string): boolean {
	const ext = legacyPath.split('.').pop()?.toLowerCase() ?? '';
	return RASTER_EXTENSIONS.has(ext);
}

/**
 * Prepare every variant and its module data without touching the filesystem.
 * The caller validates the complete CMS snapshot before committing `writes`.
 * Keys, variants, and writes are deterministic so regeneration diffs stay minimal.
 */
export async function prepareMediaVariants(
	manifest: MediaVariantsManifestInput,
	repoRoot = DEFAULT_REPO_ROOT,
	options: PrepareMediaVariantsOptions = {},
): Promise<PreparedMediaVariants> {
	// Load sharp only when preparing variants, after source resolution and auth.
	const { default: sharp } = await import('sharp');
	const staticRoot = resolve(repoRoot, manifest.sourceRoot);
	const config = options.config ?? VARIANT_CONFIG;
	const out: Record<string, MediaVariantEntry> = {};
	const writes: Array<PreparedMediaVariants['writes'][number]> = [];
	const receipt =
		options.reuse === false ? undefined : (options.receipt ?? (await readVariantReceipt(repoRoot)));
	const recipe = receipt ? await variantRecipe(config) : undefined;

	const rasterAssets = manifest.assets
		.filter((a) => isRasterAsset(a.legacyPath))
		// og/ share cards are fixed 1200x630 assets consumed via og:image URLs,
		// never through <img srcset>.
		.filter((a) => !a.legacyPath.startsWith('og/'))
		.sort((a, b) => a.legacyPath.localeCompare(b.legacyPath));

	const prepareAsset = async ({ legacyPath }: { legacyPath: string }) => {
		const assetWrites: Array<PreparedMediaVariants['writes'][number]> = [];
		const sourcePath = resolve(staticRoot, legacyPath);
		if (!existsSync(sourcePath)) {
			throw new Error(`[media-variants] missing mirrored source file: ${legacyPath}`);
		}
		const reused = await reuseVariant(receipt, staticRoot, legacyPath, config, {
			sourceDigest: options.sourceDigests?.get(legacyPath),
			recipe,
		});
		if (reused) return { legacyPath, data: reused, writes: assetWrites };

		// Buffer inputs release file handles immediately, including on Windows.
		const sourceBytes = await readFile(sourcePath);
		const source = sharp(sourceBytes);
		const meta = await source.metadata();
		if (!meta.width || !meta.height) {
			throw new Error(`[media-variants] could not read dimensions of ${legacyPath}`);
		}
		const { width, height } = meta.autoOrient;

		const originalBytes = sourceBytes.length;
		const variants: MediaVariantSource[] = [];
		const widths = pickVariantWidths(width, config.widths);
		// Bound parallel work to one source's width ladder and consume it in order.
		const encodedVariants = await Promise.all(
			widths.map((targetWidth) =>
				sharp(sourceBytes).autoOrient().resize({ width: targetWidth }).webp(config.webp).toBuffer(),
			),
		);
		for (const [index, targetWidth] of widths.entries()) {
			const encoded = encodedVariants[index]!;
			// Keep a variant only when it beats the original byte size. Otherwise fall back
			// to the original at this rung and stop the ladder (higher rungs would also fall back).
			if (encoded.length >= originalBytes) {
				variants.push({ width: targetWidth, path: `/${legacyPath}` });
				break;
			}
			const variantRelPath = variantPathFor(legacyPath, targetWidth);
			assetWrites.push({
				filePath: resolve(staticRoot, variantRelPath),
				content: encoded,
			});
			variants.push({ width: targetWidth, path: `/${variantRelPath}` });
		}

		return { legacyPath, data: { width, height, variants }, writes: assetWrites };
	};

	// Keep encoding bounded while another source fills idle width-encoding slots.
	for (let index = 0; index < rasterAssets.length; index += 2) {
		const batch = await Promise.all(rasterAssets.slice(index, index + 2).map(prepareAsset));
		for (const asset of batch) {
			out[`/${asset.legacyPath}`] = asset.data;
			writes.push(...asset.writes);
		}
	}

	return { data: out, writes };
}

/** Commit a fully prepared plan in its deterministic asset/width order, skipping identical files. */
export async function writeMediaVariants(prepared: PreparedMediaVariants): Promise<void> {
	for (const write of prepared.writes) {
		try {
			const existing = await readFile(write.filePath);
			if (existing.length === write.content.length && Buffer.compare(existing, write.content) === 0) {
				continue;
			}
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
		await mkdir(dirname(write.filePath), { recursive: true });
		await writeFile(write.filePath, write.content);
	}
}
