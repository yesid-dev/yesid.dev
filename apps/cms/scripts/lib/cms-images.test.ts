import { afterEach, describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import sharp from 'sharp';
import type { ExportData } from '../export-data';
import fixture from '../../../../packages/shared/fixtures/export-data.json';
import { addCmsImages, addPlaceholderImages, imageBlocks, MAX_IMAGE_BYTES, type CmsImageOptions } from './cms-images';
import { verifyMirrors } from './mirrored-images';
import { commitImages } from './responsive-images';
import { createFixtureSource } from './export-pipeline';
import { run } from '../export-fallbacks';

const dark = 'aaaaaaaa-0000-0000-0000-000000000001';
const light = 'aaaaaaaa-0000-0000-0000-000000000002';
const dark2 = 'aaaaaaaa-0000-0000-0000-000000000003';
const light2 = 'aaaaaaaa-0000-0000-0000-000000000004';
const roots: string[] = [];
afterEach(async () => {
	for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function options(fetcher: CmsImageOptions['fetcher']) {
	const root = await mkdtemp(resolve(tmpdir(), 'cms-images-'));
	roots.push(root);
	return {
		directusUrl: 'https://cms.yesid.dev',
		token: 'test-token',
		staticRoot: resolve(root, 'static'),
		cacheRoot: resolve(root, 'cache'),
		fetcher,
	};
}

async function publish(data: ExportData, opts: CmsImageOptions) {
	const writes = await addCmsImages(data, opts);
	return { data: data.mediaVariants ?? {}, writes };
}

const image = (id: string) => ({
	id: `image-${id.slice(-4)}`,
	type: 'image',
	data: {
		file: { fileId: id, url: '', fileURL: '' },
		caption: '',
		withBorder: false,
		withBackground: false,
		stretched: false,
	},
});

const snapshot = (): ExportData =>
	({ blogBodies: { test: { time: 1, version: '2', blocks: [image(dark)] } } }) as ExportData;

const png = () =>
	sharp({ create: { width: 800, height: 600, channels: 3, background: 'red' } }).png().toBuffer();

const transport = (
	bytes: Uint8Array,
	filename = 'single.png',
	siblings: string[] = [],
	filesById?: Record<string, string>,
	siblingsByLightName?: Record<string, string[]>,
): NonNullable<CmsImageOptions['fetcher']> => {
	return async (input, init) => {
		expect(String(input).startsWith('https://cms.yesid.dev/')).toBe(true);
		expect(init?.redirect).toBe('error');
		expect(init?.headers).toEqual({ Authorization: 'Bearer test-token' });
		const url = new URL(String(input));
		if (url.pathname === '/files') {
			const idIn = url.searchParams.get('filter[id][_in]');
			if (idIn !== null) {
				const requested = idIn.split(',').filter(Boolean);
				const data = filesById
					? requested
							.filter((id) => id in filesById)
							.map((id) => ({ id, filename_download: filesById[id]! }))
					: requested.map((id) => ({ id, filename_download: filename }));
				return Response.json({ data });
			}
			const nameIn = url.searchParams.get('filter[filename_download][_in]');
			if (nameIn !== null) {
				const requested = nameIn.split(',').filter(Boolean);
				const data = requested.flatMap((lightName) => {
					const matchedIds = siblingsByLightName ? (siblingsByLightName[lightName] ?? []) : siblings;
					return matchedIds.map((id) => ({ id, filename_download: lightName }));
				});
				return Response.json({ data });
			}
		}
		return new Response(bytes, { headers: { 'content-type': 'image/png' } });
	};
};

describe('build image publication', () => {
	it('orients JPEG pixels and metadata before selecting widths, including cache reuse without rewriting cache files', async () => {
		const bytes = await sharp({ create: { width: 800, height: 600, channels: 3, background: 'red' } })
			.withMetadata({ orientation: 6 })
			.jpeg({ quality: 100 })
			.toBuffer();
		const opts = await options(
			async () => new Response(bytes, { headers: { 'content-type': 'image/jpeg' } }),
		);
		const data: ExportData = { projects: [{ image: dark }] as never };
		const first = await publish(data, opts);
		const entry = Object.values(first.data)[0]!;
		expect([entry.width, entry.height]).toEqual([600, 800]);
		expect(entry.variants.map((row) => row.width)).toEqual([240, 600]);
		for (const variant of first.writes.filter((row) => row.filePath.endsWith('.webp'))) {
			const meta = await sharp(variant.content).metadata();
			expect(meta.height).toBe(Math.round((meta.width! * 800) / 600));
			expect(meta.orientation).toBeUndefined();
		}

		// Pin cache receipt mtime and confirm a cache hit does not rewrite it.
		const hash = Object.keys(first.data)[0]!.split('/').at(-1)!.replace(/\.jpg$/, '');
		const receiptPath = resolve(opts.cacheRoot, hash, 'receipt.json');
		const pinned = new Date('2020-01-01T00:00:00Z');
		await utimes(receiptPath, pinned, pinned);
		const beforeMtime = (await stat(receiptPath)).mtimeMs;

		expect(await publish({ projects: [{ image: dark }] as never }, opts)).toEqual(first);
		expect((await stat(receiptPath)).mtimeMs).toBe(beforeMtime);
	});

	it.each(['jpeg', 'webp', 'gif', 'avif'] as const)(
		'exports supported single-frame %s uploads with responsive metadata',
		async (format) => {
			const bytes = await sharp({
				create: { width: 700, height: 400, channels: 3, background: 'blue' },
			})
				.toFormat(format)
				.toBuffer();
			const opts = await options(
				async () => new Response(bytes, { headers: { 'content-type': `image/${format}` } }),
			);
			const data: ExportData = { projects: [{ image: dark }] as never };
			const result = await publish(data, opts);
			expect(Object.values(result.data)[0]?.width).toBe(700);
			expect(Object.values(result.data)[0]?.variants.length).toBeGreaterThan(0);
		},
	);

	it('exports an unmirrored block and hero into production modules and static output', async () => {
		const bytes = await png();
		const opts = await options(transport(bytes));
		const data = {
			...structuredClone(fixture.data),
			mediaAssets: verifyMirrors(),
			mediaVariants: {},
		} as ExportData;
		data.projects![0]!.image = dark;
		data.blogBodies![Object.keys(data.blogBodies!)[0]!]!.blocks.push(image(dark) as never);
		const source = createFixtureSource(data);
		const outcome = await run({
			...opts,
			mediaOptions: opts,
			source: 'live',
			policy: 'fail',
			dryRun: false,
			emitDir: resolve(opts.staticRoot, '../content'),
			contentSource: { ...source, kind: 'live' },
		});
		expect(outcome).toEqual({ source: 'live', emitted: 23 });
		const module = await readFile(resolve(opts.staticRoot, '../content/media-assets.ts'), 'utf8');
		expect(module).toContain(`/images/cms/${dark}/`);
		const plan = await publish(snapshot(), opts);
		await commitImages(plan.writes);
		const path = Object.keys(plan.data)[0]!;
		expect(await readFile(resolve(opts.staticRoot, path.slice(1)))).toEqual(bytes);
		expect(plan.data[path]!.variants.length).toBeGreaterThan(1);
		for (const variant of plan.data[path]!.variants) {
			expect(
				(await sharp(await readFile(resolve(opts.staticRoot, variant.path.slice(1)))).metadata())
					.format,
			).toBe('webp');
		}
		const again = await publish(snapshot(), opts);
		expect(again).toEqual(plan);
	});

	it('supports absent images, single images and optional pairs without requiring a light file', async () => {
		const bytes = await png();
		const opts = await options(transport(bytes, 'example.dark.png'));
		expect((await publish({}, opts)).writes).toEqual([]);
		const single = snapshot();
		await publish(single, opts);
		expect(imageBlocks(single)[0]!.variants).toBeUndefined();
		const pair = snapshot();
		await publish(pair, {
			...opts,
			fetcher: transport(bytes, 'example.dark.png', [light]),
		});
		expect(imageBlocks(pair)[0]!.variants?.light?.fileId).toBe(light);
		expect(Object.keys(pair.mediaAssets!)).toEqual([dark, light]);
		const explicit = snapshot();
		imageBlocks(explicit)[0]!.variants = { light: { fileId: light, fileURL: '', url: '' } };
		await publish(explicit, opts);
		expect(imageBlocks(explicit)[0]!.variants?.light?.fileId).toBe(light);
	});

	it('batches multiple dark-image lookups into at most 2 /files requests and rejects ambiguous siblings', async () => {
		const bytes = await png();
		const filesRequests: string[] = [];
		const baseTransport = transport(
			bytes,
			'a.dark.png',
			[],
			{ [dark]: 'a.dark.png', [dark2]: 'b.dark.png' },
			{ 'a.light.png': [light], 'b.light.png': [light2] },
		);
		const opts = await options(async (url, init) => {
			if (new URL(url).pathname === '/files') filesRequests.push(url);
			return baseTransport(url, init);
		});
		const multi = {
			blogBodies: { test: { time: 1, version: '2', blocks: [image(dark2), image(dark)] } },
		} as ExportData;
		await publish(multi, opts);
		expect(filesRequests).toHaveLength(2);
		expect(imageBlocks(multi)[0]!.variants?.light?.fileId).toBe(light2);
		expect(imageBlocks(multi)[1]!.variants?.light?.fileId).toBe(light);
		// Deterministic sorted order across concurrent image preparations.
		expect(Object.keys(multi.mediaAssets!)).toEqual([dark, light, dark2, light2]);

		const ambiguous = snapshot();
		await expect(
			publish(ambiguous, {
				...opts,
				fetcher: transport(bytes, 'a.dark.png', [light, light2]),
			}),
		).rejects.toThrow('Ambiguous light image filename for a.dark.png');
	});

	it('uses labelled placeholders without network and preserves committed mirrors', async () => {
		const data = snapshot();
		addPlaceholderImages(data);
		expect(data.mediaAssets?.[dark]).toBe('/images/cms-fixture-placeholder.png');
		const mirrors = verifyMirrors();
		const before = JSON.stringify(mirrors);
		const opts = await options(async () => {
			throw new Error('network forbidden');
		});
		await publish(
			{ projects: [{ image: Object.keys(mirrors)[0] }] as never, mediaAssets: mirrors },
			opts,
		);
		expect(JSON.stringify(verifyMirrors())).toBe(before);
	});

	it('emits an unmirrored fixture reference without credentials or network', async () => {
		const opts = await options(async () => {
			throw new Error('network forbidden');
		});
		const data = {
			...structuredClone(fixture.data),
			mediaAssets: verifyMirrors(),
			mediaVariants: {},
		} as ExportData;
		data.projects![0]!.image = dark;
		expect(
			await run({
				...opts,
				token: '',
				mediaOptions: opts,
				source: 'fixture',
				dryRun: false,
				contentSource: createFixtureSource(data),
				emitDir: resolve(opts.staticRoot, '../content'),
			}),
		).toEqual({ source: 'fixture', emitted: 23 });
		expect(
			await readFile(resolve(opts.staticRoot, '../content/media-assets.ts'), 'utf8'),
		).toContain('cms-fixture-placeholder.png');
	}, 30_000);

	const pixels = (width: number, height: number) =>
		sharp({ create: { width, height, channels: 3, background: 'red' } }).png().toBuffer();
	const reply = (body: ConstructorParameters<typeof Response>[0], type = 'image/png', headers = {}) =>
		new Response(body, { headers: { 'content-type': type, ...headers } });

	it.each([
		['missing', async () => new Response('', { status: 404 }), 'CMS image read failed (404)'],
		['corrupt', async () => reply('bad png'), 'unsupported image format'],
		['truncated', async () => reply((await pixels(400, 400)).subarray(0, 300)), ''],
		['oversized', async () => reply('', 'image/png', { 'content-length': String(MAX_IMAGE_BYTES + 1) }), 'exceeds 20 MiB'],
		['endless', async () => reply(new Uint8Array(MAX_IMAGE_BYTES + 1)), 'exceeds 20 MiB'],
		['text', async () => reply(await pixels(8, 8), 'text/html'), 'Unsupported CMS image type: text/html'],
		['mislabelled', async () => reply(await pixels(8, 8), 'image/jpeg'), 'invalid format, dimensions or multiple frames'],
		['too wide', async () => reply(await pixels(16001, 1)), 'invalid format, dimensions or multiple frames'],
		['too large', async () => reply(await pixels(8000, 5001)), 'exceeds pixel limit'],
		['SVG', async () => reply('<svg/>', 'image/svg+xml'), 'SVG requires a reviewed mirror'],
	])('refuses a %s image', async (_kind, respond, reason) => {
		const opts = await options(respond);
		await expect(addCmsImages({ projects: [{ image: dark }] as never }, opts)).rejects.toThrow(reason);
	});

	it('sends the build token to the pinned CMS only', async () => {
		const opts = await options(async () => {
			throw new Error('network forbidden');
		});
		await expect(
			addCmsImages({ projects: [{ image: dark }] as never }, { ...opts, directusUrl: 'https://example.com' }),
		).rejects.toThrow('pinned CMS origin');
	});

	it('fails production without writing anything when an image is refused', async () => {
		const files = transport(await png());
		const opts = await options(async (url, init) =>
			new URL(url).pathname === `/assets/${dark}` ? new Response('', { status: 404 }) : files(url, init),
		);
		const data = structuredClone(fixture.data) as unknown as ExportData;
		data.projects![0]!.image = dark;
		const emitDir = resolve(opts.staticRoot, '../content');
		expect(
			await run({
				...opts,
				mediaOptions: opts,
				source: 'live',
				policy: 'fail',
				emitDir,
				contentSource: { ...createFixtureSource(data), kind: 'live' },
			}),
		).toEqual({ source: 'none', emitted: 0 });
		expect(existsSync(emitDir)).toBe(false);
		expect(existsSync(opts.staticRoot)).toBe(false);
	});
});
