/**
 * Responsive WebP copies of raster images.
 *
 * Each copy sits beside its original as `<name>.w<width>.webp`. A receipt records the encoder, the
 * source and every output, so an unchanged image is verified instead of encoded again.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { MediaVariantEntry, MediaVariantSource } from '@repo/shared';

/** Bump for changes to resizing, naming or fallback behaviour that the config does not express. */
const ALGORITHM_REVISION = 2;

interface EncodingConfig {
	/** Ascending widths; the last one serves the lightbox. */
	readonly widths: readonly number[];
	readonly webp: { readonly quality: number; readonly effort: number };
}

const DEFAULT_CONFIG: EncodingConfig = {
	widths: [240, 600, 1200, 1600],
	webp: { quality: 82, effort: 4 },
};

export interface ImageWrite {
	filePath: string;
	content: Uint8Array;
}

interface ReceiptEntry {
	sourceSha256: string;
	data: MediaVariantEntry;
	/** SHA-256 of each encoded copy, by its public path. */
	outputs: Record<string, string>;
}

export interface ImageReceipt {
	recipe: string;
	assets: Record<string, ReceiptEntry>;
}

export interface ResponsiveImages {
	/** Intrinsic size and copies, keyed by the original's public path. */
	data: Record<string, MediaVariantEntry>;
	/** Copies that need writing. Empty when every image matches its receipt. */
	writes: ImageWrite[];
	receipt: ImageReceipt;
}

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const loadSharp = async () => (await import('sharp')).default;

async function encodingRecipe(config: EncodingConfig): Promise<string> {
	const { versions } = await loadSharp();
	return JSON.stringify({
		algorithm: ALGORITHM_REVISION,
		...config,
		sharp: versions.sharp,
		vips: versions.vips,
		webpVersion: versions.webp,
	});
}

/** Rungs below the intrinsic width, then the intrinsic width itself unless it passes the top rung. */
function rungs(intrinsicWidth: number, widths: readonly number[]): number[] {
	const below = widths.filter((width) => width < intrinsicWidth);
	const top = widths.at(-1);
	return top !== undefined && intrinsicWidth <= top ? [...below, intrinsicWidth] : below;
}

const copyPath = (path: string, width: number): string => `${path.replace(/\.[^./]+$/, '')}.w${width}.webp`;

async function readIfPresent(path: string): Promise<Buffer | undefined> {
	try {
		return await readFile(path);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
		throw error;
	}
}

/** True when the receipt describes this source, this ladder, and the copies on disk. */
async function matchesReceipt(
	entry: ReceiptEntry,
	root: string,
	path: string,
	source: { bytes: Buffer; width: number; height: number },
	config: EncodingConfig,
): Promise<boolean> {
	const { data, outputs } = entry;
	if (entry.sourceSha256 !== sha256(source.bytes)) return false;
	if (data.width !== source.width || data.height !== source.height) return false;

	const widths = rungs(source.width, config.widths);
	const last = data.variants.at(-1);
	if (!last || data.variants.length > widths.length) return false;
	// The ladder ends at the original once an encoded copy stops being smaller.
	const endsAtOriginal = last.path === `/${path}`;
	if (endsAtOriginal ? last.width !== widths[data.variants.length - 1] : data.variants.length !== widths.length) return false;
	const copies = endsAtOriginal ? data.variants.slice(0, -1) : data.variants;
	if (Object.keys(outputs).length !== copies.length) return false;

	const sharp = await loadSharp();
	for (const [index, copy] of copies.entries()) {
		const width = widths[index]!;
		if (copy.width !== width || copy.path !== `/${copyPath(path, width)}`) return false;
		const bytes = await readIfPresent(resolve(root, copy.path.slice(1)));
		if (!bytes || bytes.length >= source.bytes.length || sha256(bytes) !== outputs[copy.path]) return false;
		const meta = await sharp(bytes).metadata();
		// JPEG shrink-on-load can round the scaled height by one pixel.
		const height = Math.max(1, Math.round((source.height * width) / source.width));
		if (meta.format !== 'webp' || meta.width !== width || !meta.height || Math.abs(meta.height - height) > 1) return false;
	}
	return true;
}

async function prepareImage(root: string, path: string, known: ReceiptEntry | undefined, config: EncodingConfig) {
	const sharp = await loadSharp();
	const sourceBytes = await readIfPresent(resolve(root, path));
	if (!sourceBytes) throw new Error(`[images] missing source file: ${path}`);
	const { width, height } = (await sharp(sourceBytes).metadata()).autoOrient;
	if (!width || !height) throw new Error(`[images] could not read dimensions of ${path}`);
	if (known && (await matchesReceipt(known, root, path, { bytes: sourceBytes, width, height }, config))) {
		return { path, entry: known, writes: [] };
	}

	const widths = rungs(width, config.widths);
	const encoded = await Promise.all(
		widths.map((target) => sharp(sourceBytes).autoOrient().resize({ width: target }).webp(config.webp).toBuffer()),
	);
	const variants: MediaVariantSource[] = [];
	const outputs: Record<string, string> = {};
	const writes: ImageWrite[] = [];
	for (const [index, target] of widths.entries()) {
		const content = encoded[index]!;
		// A copy that is not smaller ends the ladder at the original; higher rungs would not be smaller either.
		if (content.length >= sourceBytes.length) {
			variants.push({ width: target, path: `/${path}` });
			break;
		}
		const copy = copyPath(path, target);
		variants.push({ width: target, path: `/${copy}` });
		outputs[`/${copy}`] = sha256(content);
		writes.push({ filePath: resolve(root, copy), content });
	}
	return { path, entry: { sourceSha256: sha256(sourceBytes), data: { width, height, variants }, outputs }, writes };
}

/**
 * Plan every copy of the raster images at `paths`, relative to `root`, without writing anything.
 * The caller commits `writes` once the whole export is valid. Output order is stable.
 */
export async function prepareResponsiveImages(
	root: string,
	paths: readonly string[],
	{ receipt, config = DEFAULT_CONFIG }: { receipt?: ImageReceipt; config?: EncodingConfig } = {},
): Promise<ResponsiveImages> {
	const recipe = await encodingRecipe(config);
	const known = receipt?.recipe === recipe ? receipt.assets : {};
	const plan: ResponsiveImages = { data: {}, writes: [], receipt: { recipe, assets: {} } };
	const rasters = paths.filter((path) => /\.(png|jpe?g|webp|gif|avif)$/i.test(path)).sort((a, b) => a.localeCompare(b));
	// Two sources at a time: each one already encodes its whole ladder in parallel.
	for (let index = 0; index < rasters.length; index += 2) {
		const batch = rasters.slice(index, index + 2).map((path) => prepareImage(root, path, known[path], config));
		for (const { path, entry, writes } of await Promise.all(batch)) {
			plan.data[`/${path}`] = entry.data;
			plan.receipt.assets[path] = entry;
			plan.writes.push(...writes);
		}
	}
	return plan;
}

/** Write planned images, leaving identical files untouched. */
export async function commitImages(writes: readonly ImageWrite[]): Promise<void> {
	for (const { filePath, content } of writes) {
		if ((await readIfPresent(filePath))?.equals(content)) continue;
		await mkdir(dirname(filePath), { recursive: true });
		await writeFile(filePath, content);
	}
}
