/** CMS originals are read on every live build; only verified encodings are cached. */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import type { ImageBlock } from '@repo/shared';
import type { ExportData } from '../export-data';
import { FILE_ID, imageBlocks, referencedMedia } from './content-media';
import { prepareMediaVariants, writeMediaVariants, type PreparedMediaVariants } from './media-variants';
import { createQueuedFetch } from './queued-fetch';
import { assertPinnedCmsOrigin } from './sdk';
import { createVariantReceipt, reuseVariant, type VariantReceipt } from './variant-receipt';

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

export interface BuildMediaOptions {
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

function cmsReader(options: BuildMediaOptions) {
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

async function encode(bytes: Buffer, hash: string, extension: string, options: BuildMediaOptions) {
	const root = resolve(options.cacheRoot, hash);
	const legacyPath = `images/${hash}.${extension}`;
	const source = resolve(root, legacyPath);
	let receipt: VariantReceipt | undefined;
	try {
		receipt = JSON.parse(await readFile(resolve(root, 'receipt.json'), 'utf8'));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !(error instanceof SyntaxError)) {
			throw error;
		}
	}
	if (receipt && receipt.assets[legacyPath]?.sourceSha256 === hash && existsSync(source)) {
		const reused = await reuseVariant(receipt, root, legacyPath);
		if (reused) return { root, legacyPath, entry: reused };
	}

	await mkdir(dirname(source), { recursive: true });
	await writeFile(source, bytes);
	const manifest = { sourceRoot: '.', assets: [{ legacyPath }] };
	const prepared = await prepareMediaVariants(manifest, root, { reuse: false });
	await writeMediaVariants(prepared);
	await writeFile(
		resolve(root, 'receipt.json'),
		JSON.stringify(await createVariantReceipt(manifest, prepared, root)),
	);
	return { root, legacyPath, entry: prepared.data[`/${legacyPath}`]! };
}

async function prepareImage(
	id: string,
	read: ReturnType<typeof cmsReader>,
	options: BuildMediaOptions,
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
	const hash = createHash('sha256').update(bytes).digest('hex');
	const extension = mime === 'image/jpeg' ? 'jpg' : mime.slice(6);
	const encodeKey = `${hash}.${extension}`;
	let encodePromise = inFlightEncodes.get(encodeKey);
	if (!encodePromise) {
		encodePromise = encode(bytes, hash, extension, options);
		inFlightEncodes.set(encodeKey, encodePromise);
	}
	const cached = await encodePromise;
	const path = `/images/cms/${id}/${hash}.${extension}`;
	const writes: Array<PreparedMediaVariants['writes'][number]> = [
		{ filePath: resolve(options.staticRoot, path.slice(1)), content: bytes },
	];
	const variants = [];
	for (const variant of cached.entry.variants) {
		const output = variant.path.replace('/images/', `/images/cms/${id}/`);
		if (variant.path !== `/${cached.legacyPath}`) {
			writes.push({
				filePath: resolve(options.staticRoot, output.slice(1)),
				content: await readFile(resolve(cached.root, variant.path.slice(1))),
			});
		}
		variants.push({ ...variant, path: output });
	}
	return { path, entry: { ...cached.entry, variants }, writes };
}

/** Return a plan; caller commits static files only after all content validates. */
export async function prepareBuildMedia(
	data: ExportData,
	options: BuildMediaOptions,
): Promise<PreparedMediaVariants> {
	if (referencedMedia(data).every((id) => data.mediaAssets?.[id])) {
		return { data: data.mediaVariants ?? {}, writes: [] };
	}
	const read = cmsReader(options);
	await pairImages(data, read);
	const assets = { ...data.mediaAssets };
	const variants = { ...data.mediaVariants };
	const writes: Array<PreparedMediaVariants['writes'][number]> = [];
	const unmirrored = referencedMedia(data).filter((id) => !assets[id]);
	const results = new Array<Awaited<ReturnType<typeof prepareImage>>>(unmirrored.length);
	const inFlightEncodes = new Map<string, ReturnType<typeof encode>>();
	let nextIndex = 0;
	const worker = async () => {
		while (nextIndex < unmirrored.length) {
			const index = nextIndex++;
			results[index] = await prepareImage(unmirrored[index]!, read, options, inFlightEncodes);
		}
	};
	await Promise.all(
		Array.from({ length: Math.min(MEDIA_CONCURRENCY, unmirrored.length) }, worker),
	);
	for (let i = 0; i < unmirrored.length; i++) {
		const id = unmirrored[i]!;
		const image = results[i]!;
		assets[id] = image.path;
		variants[image.path] = image.entry;
		writes.push(...image.writes);
	}
	data.mediaAssets = assets;
	data.mediaVariants = variants;
	return { data: variants, writes };
}
