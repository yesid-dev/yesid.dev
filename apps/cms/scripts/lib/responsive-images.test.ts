import { afterEach, describe, expect, it } from 'bun:test';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import receiptJson from '../../fixtures/media-variants-receipt.json';
import { STATIC_ROOT } from './mirrored-images';
import { commitImages, prepareResponsiveImages, sha256, type ImageReceipt } from './responsive-images';

const committed = receiptJson as ImageReceipt;
const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A folder holding one uncompressed image, so every encoded copy is smaller. */
async function folder(path = 'sample.png', width = 300, height = 200) {
	const root = mkdtempSync(join(tmpdir(), 'responsive-images-'));
	roots.push(root);
	mkdirSync(dirname(join(root, path)), { recursive: true });
	await sharp({ create: { width, height, channels: 3, background: '#6644cc' } }).png({ compressionLevel: 0 }).toFile(join(root, path));
	return root;
}

/** Encode and commit the sample, returning what a later run can reuse. */
async function encoded() {
	const root = await folder();
	const first = await prepareResponsiveImages(root, ['sample.png']);
	await commitImages(first.writes);
	return { root, first, receipt: first.receipt };
}

const widthsOf = async (width: number) => {
	const root = await folder('sample.png', width, 40);
	return (await prepareResponsiveImages(root, ['sample.png'])).data['/sample.png']!.variants.map((copy) => copy.width);
};

describe('planned copies', () => {
	it('covers each rung below the source and the source itself, without upscaling', async () => {
		expect(await widthsOf(200)).toEqual([200]);
		expect(await widthsOf(600)).toEqual([240, 600]);
		expect(await widthsOf(1222)).toEqual([240, 600, 1200, 1222]);
		expect(await widthsOf(1600)).toEqual([240, 600, 1200, 1600]);
		expect(await widthsOf(2482)).toEqual([240, 600, 1200, 1600]);
	});

	it('names copies after the final extension, in a stable order, and writes only on commit', async () => {
		const root = await folder('images/v2.0/shot.png', 800, 600);
		mkdirSync(join(root, 'images/z'));
		copyFileSync(join(root, 'images/v2.0/shot.png'), join(root, 'images/z/last.png'));
		writeFileSync(join(root, 'images/drawing.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
		const plan = await prepareResponsiveImages(root, ['images/z/last.png', 'images/drawing.svg', 'images/v2.0/shot.png']);
		expect(Object.keys(plan.data)).toEqual(['/images/v2.0/shot.png', '/images/z/last.png']);
		expect(plan.data['/images/v2.0/shot.png']).toEqual({ width: 800, height: 600, variants: [
			{ width: 240, path: '/images/v2.0/shot.w240.webp' },
			{ width: 600, path: '/images/v2.0/shot.w600.webp' },
			{ width: 800, path: '/images/v2.0/shot.w800.webp' },
		] });
		const firstCopy = join(root, 'images/v2.0/shot.w240.webp');
		expect(plan.writes[0]!.filePath).toBe(firstCopy);
		expect(existsSync(firstCopy)).toBe(false);
		await commitImages(plan.writes);
		expect((await sharp(readFileSync(firstCopy)).metadata()).format).toBe('webp');
	});

	it('leaves identical files untouched on commit', async () => {
		const { first } = await encoded();
		const target = first.writes[0]!.filePath;
		const pinned = new Date('2020-01-01T00:00:00Z');
		utimesSync(target, pinned, pinned);
		await commitImages(first.writes);
		expect(statSync(target).mtimeMs).toBe(pinned.getTime());
	});

	it('uses the oriented size of a rotated JPEG and reuses it', async () => {
		const root = await folder();
		await sharp({ create: { width: 800, height: 600, channels: 3, background: 'red' } })
			.withMetadata({ orientation: 6 }).jpeg({ quality: 100 }).toFile(join(root, 'portrait.jpg'));
		const first = await prepareResponsiveImages(root, ['portrait.jpg']);
		expect(first.data['/portrait.jpg']).toMatchObject({ width: 600, height: 800 });
		expect(first.data['/portrait.jpg']!.variants.map((copy) => copy.width)).toEqual([240, 600]);
		await commitImages(first.writes);
		expect((await prepareResponsiveImages(root, ['portrait.jpg'], first)).writes).toEqual([]);
	});

	it('refuses a missing source', async () => {
		const { root, receipt } = await encoded();
		unlinkSync(join(root, 'sample.png'));
		await expect(prepareResponsiveImages(root, ['sample.png'], { receipt })).rejects.toThrow('missing source file: sample.png');
	});
});

describe('verified reuse', () => {
	it('reuses committed images whose ladder ends at the original', async () => {
		const paths = Object.keys(committed.assets).filter((path) =>
			committed.assets[path]!.data.variants.some((copy) => copy.path === `/${path}`));
		expect(paths.length).toBeGreaterThan(0);
		const reused = await prepareResponsiveImages(STATIC_ROOT, paths, { receipt: committed });
		expect(reused.writes).toEqual([]);
		for (const path of paths) expect(reused.receipt.assets[path]).toEqual(committed.assets[path]);
		// One fresh encoding proves the committed copies and receipt are what this encoder produces.
		const fresh = await prepareResponsiveImages(STATIC_ROOT, [paths[0]!]);
		expect(fresh.receipt.assets[paths[0]!]).toEqual(committed.assets[paths[0]!]);
		for (const { filePath, content } of fresh.writes) expect(Buffer.from(content)).toEqual(readFileSync(filePath));
	});

	it('writes nothing when source, copies and encoder match the receipt', async () => {
		const { root, first, receipt } = await encoded();
		expect(await prepareResponsiveImages(root, ['sample.png'], { receipt })).toEqual({ ...first, writes: [] });
	});

	type Entry = ImageReceipt['assets'][string];
	it.each([
		['wrong size', (entry: Entry) => { entry.data.width = 9999; entry.data.height = 1; }],
		['wrong rung width', (entry: Entry) => { entry.data.variants[0]!.width = 999; }],
		['missing rung', (entry: Entry) => { entry.data.variants = entry.data.variants.slice(0, -1); }],
		['no rungs', (entry: Entry) => { entry.data.variants = []; }],
		['foreign path', (entry: Entry) => { entry.data.variants[0]!.path = '/other.webp'; }],
		['original before the last rung', (entry: Entry) => { entry.data.variants[0]!.path = '/sample.png'; }],
		['original at a wrong width', (entry: Entry) => { entry.data.variants = [entry.data.variants[0]!, { width: 999, path: '/sample.png' }]; }],
		['extra output', (entry: Entry) => { entry.outputs['/sample.png'] = entry.sourceSha256; }],
		['missing output', (entry: Entry) => { delete entry.outputs['/sample.w240.webp']; }],
		['other source', (entry: Entry) => { entry.sourceSha256 = '0'.repeat(64); }],
	])('encodes again for a receipt with %s', async (_name, change) => {
		const { root, first, receipt } = await encoded();
		const changed = structuredClone(receipt);
		change(changed.assets['sample.png']!);
		expect(await prepareResponsiveImages(root, ['sample.png'], { receipt: changed })).toEqual(first);
	});

	it('encodes again for changed, missing or wrongly sized copies and another encoder', async () => {
		const { root, first, receipt } = await encoded();
		const again = () => prepareResponsiveImages(root, ['sample.png'], { receipt });
		const copy = first.writes[0]!.filePath;
		writeFileSync(copy, 'corrupt');
		expect((await again()).writes).toEqual(first.writes);
		expect(readFileSync(copy, 'utf8')).toBe('corrupt');
		unlinkSync(copy);
		expect((await again()).writes).toEqual(first.writes);

		// A matching digest cannot authorize wrong output geometry.
		await sharp({ create: { width: 240, height: 20, channels: 3, background: '#6644cc' } }).webp().toFile(copy);
		const resized = structuredClone(receipt);
		resized.assets['sample.png']!.outputs['/sample.w240.webp'] = sha256(readFileSync(copy));
		expect((await prepareResponsiveImages(root, ['sample.png'], { receipt: resized })).writes).toEqual(first.writes);

		await commitImages(first.writes);
		expect((await prepareResponsiveImages(root, ['sample.png'], { receipt: { ...receipt, recipe: 'old encoder' } })).writes).toEqual(first.writes);
	});

	it.each([
		['quality', { widths: [240, 600, 1200, 1600], webp: { quality: 20, effort: 4 } }],
		['effort', { widths: [240, 600, 1200, 1600], webp: { quality: 82, effort: 6 } }],
		['widths', { widths: [120, 240, 600, 1200, 1600], webp: { quality: 82, effort: 4 } }],
	])('encodes again when %s changes', async (_name, config) => {
		const { root, receipt } = await encoded();
		const changed = await prepareResponsiveImages(root, ['sample.png'], { receipt, config });
		expect(changed.writes.length).toBeGreaterThan(0);
		expect(changed).toEqual(await prepareResponsiveImages(root, ['sample.png'], { config }));
	});
});
