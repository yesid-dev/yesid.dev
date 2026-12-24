/** The images committed under apps/web/static that stand in for their Directus files. */
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import type { ExportData } from '../export-data';
import manifestJson from '../../fixtures/mirrored-images.json';
import {
	commitImages,
	prepareResponsiveImages,
	sha256,
	type ImageReceipt,
	type ImageWrite,
} from './responsive-images';

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
export const STATIC_ROOT = resolve(REPO_ROOT, 'apps/web/static');
const RECEIPT_PATH = resolve(REPO_ROOT, 'apps/cms/fixtures/media-variants-receipt.json');

const MirroredImageSchema = z.object({
	/** Path below apps/web/static. */
	path: z.string().regex(/^(images|og)\//),
	/** The Directus file it stands in for. */
	id: z.uuid(),
	sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export type MirroredImage = z.infer<typeof MirroredImageSchema>;

export const mirroredImages: readonly MirroredImage[] = z.array(MirroredImageSchema).min(1).parse(manifestJson);

/** Directus id to public path, once every committed file matches its recorded bytes. */
export function verifyMirrors(images = mirroredImages, root = STATIC_ROOT): Record<string, string> {
	const missing = images.filter(({ path }) => !existsSync(resolve(root, path)));
	if (missing.length) throw new Error(`[images] missing mirrored file(s): ${missing.map(({ path }) => path).join(', ')}`);
	const changed = images.filter((image) => sha256(readFileSync(resolve(root, image.path))) !== image.sha256);
	if (changed.length) throw new Error(`[images] sha256 mismatch for mirrored file(s): ${changed.map(({ path }) => path).join(', ')}`);
	return Object.fromEntries(images.map(({ id, path }) => [id, `/${path}`]));
}

/** Share cards are fixed 1200x630 files for og:image, so they need no responsive copies. */
const responsivePaths = () => mirroredImages.map(({ path }) => path).filter((path) => !path.startsWith('og/'));

/** Point the export at the committed images. Returns the copies that need writing. */
export async function addMirroredImages(data: ExportData): Promise<ImageWrite[]> {
	const receipt = JSON.parse(readFileSync(RECEIPT_PATH, 'utf8')) as ImageReceipt;
	data.mediaAssets = verifyMirrors();
	const responsive = await prepareResponsiveImages(STATIC_ROOT, responsivePaths(), { receipt });
	data.mediaVariants = responsive.data;
	return responsive.writes;
}

/** Encode every committed image again and record the result. */
export async function refreshMirroredImages(): Promise<void> {
	verifyMirrors();
	const { writes, receipt } = await prepareResponsiveImages(STATIC_ROOT, responsivePaths());
	await commitImages(writes);
	await writeFile(RECEIPT_PATH, `${JSON.stringify(receipt, null, '\t')}\n`);
}
