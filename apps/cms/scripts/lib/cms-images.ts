/**
 * The images content references that are not mirrored in the repository. A live export downloads each
 * original from the CMS on every build; only verified encodings are cached.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import type { ImageBlock } from '@repo/shared';
import type { ExportData } from '../export-data';
import { createQueuedFetch } from './queued-fetch';
import {
	commitImages,
	prepareResponsiveImages,
	sha256,
	type ImageReceipt,
	type ImageWrite,
} from './responsive-images';
import { assertPinnedCmsOrigin } from './sdk';

const FILE_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$(?![\s\S])/i;
const mediaFields = new Set(['image', 'imageLight', 'imageSecondary', 'imageSecondaryLight',
	'coverImage', 'ogImage', 'defaultOgImage', 'fileId']);

export function imageBlocks(value: unknown): ImageBlock['data'][] {
	if (!value || typeof value !== 'object') return [];
	const record = value as Record<string, unknown>;
	return [...(record.type === 'image' && record.data ? [(record as unknown as ImageBlock).data] : []),
		...Object.values(record).flatMap(imageBlocks)];
}

function referencedMedia(data: ExportData): string[] {
	const ids = new Set<string>();
	for (const block of imageBlocks(data)) {
		for (const file of [block.file, block.variants?.light]) {
			if (file && !file.fileId && !/^\/(images|svg|og)\//.test(file.url)) {
				throw new Error('Image blocks must select a CMS file or an existing site-local image');
			}
		}
	}
	function visit(value: unknown): void {
		if (!value || typeof value !== 'object') return;
		for (const [key, child] of Object.entries(value)) {
			if (mediaFields.has(key) && typeof child === 'string' && child && !child.startsWith('/')) {
				if (!FILE_ID.test(child)) throw new Error(`Invalid CMS image identity: ${child}`);
				ids.add(child);
			} else visit(child);
		}
	}
	const { mediaAssets: _assets, mediaVariants: _variants, ...content } = data;
	visit(content);
	return [...ids].sort();
}

/** Stand-ins for a fixture export. They are conspicuous and never resolve against the CMS. */
export function addPlaceholderImages(data: ExportData): void {
	const assets = { ...data.mediaAssets };
	for (const id of referencedMedia(data)) assets[id] ??= '/images/cms-fixture-placeholder.png';
	data.mediaAssets = assets;
}

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const FILES_QUERY_CHUNK_SIZE = 100;
const MEDIA_CONCURRENCY = 4;
const MIME_FORMATS: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpeg',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'image/avif': 'heif',
};

export interface CmsImageOptions {
	directusUrl: string;
	token: string;
	staticRoot: string;
	cacheRoot: string;
	fetcher?: (url: string, init: RequestInit) => Promise<Response>;
}

async function boundedBytes(response: Response): Promise<Buffer> {
	if (Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES) {
		throw new Error('CMS image exceeds 20 MiB');
	}
	if (!response.body) throw new Error('CMS image has no body');
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.length;
			if (size > MAX_IMAGE_BYTES) throw new Error('CMS image exceeds 20 MiB');
			chunks.push(value);
		}
	} finally {
		await reader.cancel();
	}
	return Buffer.concat(chunks);
}

function cmsReader(options: CmsImageOptions) {
	const origin = assertPinnedCmsOrigin(
		options.directusUrl,
		'Build images require the pinned CMS origin',
	);
	const customFetcher = options.fetcher;
	const transport = customFetcher ?? createQueuedFetch({ maxConcurrent: 6, timeoutMs: 20_000 });
	return async (path: string) => {
		const init: RequestInit = {
			headers: { Authorization: `Bearer ${options.token}` },
			redirect: 'error',
			...(customFetcher ? { signal: AbortSignal.timeout(20_000) } : {}),
		};
		const response = await transport(`${origin}${path}`, init);
		if (!response.ok) throw new Error(`CMS image read failed (${response.status})`);
		return response;
	};
}

const FileRecordListSchema = z.object({
	data: z.array(z.object({ id: z.string(), filename_download: z.string() })),
});

/** Native image tool has no light selector. A unique optional filename sibling supplies it. */
async function pairImages(data: ExportData, read: ReturnType<typeof cmsReader>): Promise<void> {
	const candidates: Array<{ block: ImageBlock['data']; id: string }> = [];
	const ids = new Set<string>();
	for (const block of imageBlocks(data)) {
		const id = block.file.fileId;
		if (!id || block.variants?.light || data.mediaAssets?.[id]) continue;
		if (!FILE_ID.test(id)) throw new Error('Invalid CMS image UUID');
		candidates.push({ block, id });
		ids.add(id);
	}
	if (ids.size === 0) return;

	const names = new Map<string, string>();
	const idList = [...ids];
	for (let i = 0; i < idList.length; i += FILES_QUERY_CHUNK_SIZE) {
		const chunk = idList.slice(i, i + FILES_QUERY_CHUNK_SIZE);
		const query = new URLSearchParams({
			'filter[id][_in]': chunk.join(','),
			fields: 'id,filename_download',
			limit: String(chunk.length),
		});
		const result = FileRecordListSchema.parse(await (await read(`/files?${query}`)).json());
		for (const file of result.data) {
			names.set(file.id, file.filename_download);
		}
	}
	for (const id of idList) {
		if (!names.has(id)) throw new Error('CMS image read failed (404)');
	}

	const darkToLightName = new Map<string, string>();
	for (const filename of names.values()) {
		if (filename.includes('.dark.')) {
			darkToLightName.set(filename, filename.replace('.dark.', '.light.'));
		}
	}
	if (darkToLightName.size === 0) return;

	const lightMatches = new Map<string, string[]>();
	const lightNames = [...new Set(darkToLightName.values())];
	for (let i = 0; i < lightNames.length; i += FILES_QUERY_CHUNK_SIZE) {
		const chunk = lightNames.slice(i, i + FILES_QUERY_CHUNK_SIZE);
		const query = new URLSearchParams({
			'filter[filename_download][_in]': chunk.join(','),
			fields: 'id,filename_download',
			limit: '-1',
		});
		const result = FileRecordListSchema.parse(await (await read(`/files?${query}`)).json());
		for (const file of result.data) {
			const list = lightMatches.get(file.filename_download) ?? [];
			list.push(file.id);
			lightMatches.set(file.filename_download, list);
		}
	}

	for (const { block, id } of candidates) {
		const filename = names.get(id)!;
		const lightName = darkToLightName.get(filename);
		if (!lightName) continue;
		const matches = lightMatches.get(lightName) ?? [];
		if (matches.length > 1) throw new Error(`Ambiguous light image filename for ${filename}`);
		const light = matches[0];
		if (light && !FILE_ID.test(light)) throw new Error('Invalid CMS light image UUID');
		if (light) block.variants = { light: { fileId: light, fileURL: '', url: '' } };
	}
}

/** Encode one original in its own cache folder, or reuse the verified copies there. */
async function encode(bytes: Buffer, hash: string, extension: string, options: CmsImageOptions) {
	const root = resolve(options.cacheRoot, hash);
	const path = `images/${hash}.${extension}`;
	const receiptPath = resolve(root, 'receipt.json');
	// The copies are checked against the cached original, so it must hold the downloaded bytes.
	await commitImages([{ filePath: resolve(root, path), content: bytes }]);
	const saved = existsSync(receiptPath) ? await readFile(receiptPath, 'utf8') : '';
	const prepared = await prepareResponsiveImages(root, [path], { receipt: parseReceipt(saved) });
	await commitImages(prepared.writes);
	const receipt = JSON.stringify(prepared.receipt);
	if (receipt !== saved) await writeFile(receiptPath, receipt);
	return { root, path, entry: prepared.data[`/${path}`]! };
}

/** An interrupted build can leave a partial receipt; its image is encoded again. */
function parseReceipt(text: string): ImageReceipt | undefined {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

async function prepareImage(
	id: string,
	read: ReturnType<typeof cmsReader>,
	options: CmsImageOptions,
	inFlightEncodes: Map<string, ReturnType<typeof encode>>,
) {
	const response = await read(`/assets/${id}`);
	const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
	if (!MIME_FORMATS[mime]) {
		throw new Error(`Unsupported CMS image type: ${mime}; SVG requires a reviewed mirror`);
	}
	const bytes = await boundedBytes(response);
	const { default: sharp } = await import('sharp');
	const decoder = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: 'warning' }).autoOrient();
	const meta = await decoder.metadata();
	const { width, height } = meta.autoOrient;
	if (
		meta.format !== MIME_FORMATS[mime] ||
		!width ||
		!height ||
		width > 16000 ||
		height > 16000 ||
		width * height > MAX_PIXELS ||
		(meta.pages ?? 1) > 1
	) {
		throw new Error('CMS image has invalid format, dimensions or multiple frames');
	}
	// Metadata alone does not prove that the entire compressed image decodes.
	await decoder.stats();
	const hash = sha256(bytes);
	const extension = mime === 'image/jpeg' ? 'jpg' : mime.slice(6);
	const encodeKey = `${hash}.${extension}`;
	let encodePromise = inFlightEncodes.get(encodeKey);
	if (!encodePromise) {
		encodePromise = encode(bytes, hash, extension, options);
		inFlightEncodes.set(encodeKey, encodePromise);
	}
	const cached = await encodePromise;
	const path = `/images/cms/${id}/${hash}.${extension}`;
	const writes: ImageWrite[] = [
		{ filePath: resolve(options.staticRoot, path.slice(1)), content: bytes },
	];
	const variants = [];
	for (const variant of cached.entry.variants) {
		const output = variant.path.replace('/images/', `/images/cms/${id}/`);
		if (variant.path !== `/${cached.path}`) {
			writes.push({
				filePath: resolve(options.staticRoot, output.slice(1)),
				content: await readFile(resolve(cached.root, variant.path.slice(1))),
			});
		}
		variants.push({ ...variant, path: output });
	}
	return { path, entry: { ...cached.entry, variants }, writes };
}

/**
 * Publish every referenced original that `data.mediaAssets` does not already resolve, and pair dark
 * screenshots with their light siblings. Updates `data` and returns the files; the caller writes
 * them only after all content validates.
 */
export async function addCmsImages(data: ExportData, options: CmsImageOptions): Promise<ImageWrite[]> {
	const unresolved = () => referencedMedia(data).filter((id) => !data.mediaAssets?.[id]);
	if (unresolved().length === 0) return [];
	const read = cmsReader(options);
	await pairImages(data, read);
	const ids = unresolved();
	const images = new Array<Awaited<ReturnType<typeof prepareImage>>>(ids.length);
	const inFlightEncodes = new Map<string, ReturnType<typeof encode>>();
	let next = 0;
	const worker = async () => {
		while (next < ids.length) {
			const index = next++;
			images[index] = await prepareImage(ids[index]!, read, options, inFlightEncodes);
		}
	};
	await Promise.all(Array.from({ length: Math.min(MEDIA_CONCURRENCY, ids.length) }, worker));
	data.mediaAssets = { ...data.mediaAssets, ...Object.fromEntries(ids.map((id, i) => [id, images[i]!.path])) };
	data.mediaVariants = { ...data.mediaVariants, ...Object.fromEntries(images.map(({ path, entry }) => [path, entry])) };
	return images.flatMap(({ writes }) => writes);
}
