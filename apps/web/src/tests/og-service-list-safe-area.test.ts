import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const WEB_ROOT = resolve(import.meta.dirname, '..', '..');
const REPO_ROOT = resolve(WEB_ROOT, '..', '..');
const tokens = JSON.parse(readFileSync(join(WEB_ROOT, 'node_modules/@yesid/tokens/tokens.json'), 'utf8'));
const muted: string = tokens.color.dark['muted-foreground'].$value;
const MUTED = {
	r: parseInt(muted.slice(1, 3), 16),
	g: parseInt(muted.slice(3, 5), 16),
	b: parseInt(muted.slice(5, 7), 16),
};

function closeToMuted(r: number, g: number, b: number): boolean {
	return Math.abs(r - MUTED.r) <= 8 && Math.abs(g - MUTED.g) <= 8 && Math.abs(b - MUTED.b) <= 8;
}

function filesUnder(root: string, relative = ''): string[] {
	return readdirSync(join(root, relative), { withFileTypes: true }).flatMap((entry) => {
		const path = join(relative, entry.name);
		return entry.isDirectory() ? filesUnder(root, path) : [path];
	});
}

function paeth(a: number, b: number, c: number): number {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	if (pa <= pb && pa <= pc) return a;
	return pb <= pc ? b : c;
}

function decodePng(bytes: Buffer): { width: number; height: number; rgb: Uint8Array } {
	const sig = [137, 80, 78, 71, 13, 10, 26, 10];
	if (!bytes.subarray(0, 8).equals(Buffer.from(sig))) throw new Error('Not a PNG');
	let width = 0;
	let height = 0;
	let colorType = 0;
	let palette: Uint8Array | null = null;
	const idat: Buffer[] = [];
	for (let offset = 8; offset < bytes.length; ) {
		const length = bytes.readUInt32BE(offset);
		const type = bytes.toString('ascii', offset + 4, offset + 8);
		const data = bytes.subarray(offset + 8, offset + 8 + length);
		if (type === 'IHDR') {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			colorType = data[9]!;
		} else if (type === 'PLTE') {
			palette = data;
		} else if (type === 'IDAT') {
			idat.push(data);
		} else if (type === 'IEND') {
			break;
		}
		offset += 12 + length;
	}
	const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 3 ? 1 : 0;
	if (!bpp) throw new Error(`Unsupported PNG color type ${colorType}`);
	const raw = inflateSync(Buffer.concat(idat));
	const stride = width * bpp;
	const scanlines = new Uint8Array(height * stride);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)]!;
		const rowStart = y * stride;
		const srcStart = y * (stride + 1) + 1;
		for (let x = 0; x < stride; x++) {
			const a = x >= bpp ? scanlines[rowStart + x - bpp]! : 0;
			const b = y > 0 ? scanlines[rowStart - stride + x]! : 0;
			const c = x >= bpp && y > 0 ? scanlines[rowStart - stride + x - bpp]! : 0;
			const byte = raw[srcStart + x]!;
			const val =
				filter === 0 ? byte
				: filter === 1 ? (byte + a) & 255
				: filter === 2 ? (byte + b) & 255
				: filter === 3 ? (byte + ((a + b) >> 1)) & 255
				: (byte + paeth(a, b, c)) & 255;
			scanlines[rowStart + x] = val;
		}
	}
	const rgb = new Uint8Array(width * height * 3);
	for (let i = 0; i < width * height; i++) {
		if (colorType === 3 && palette) {
			const idx = scanlines[i]! * 3;
			rgb[i * 3] = palette[idx]!;
			rgb[i * 3 + 1] = palette[idx + 1]!;
			rgb[i * 3 + 2] = palette[idx + 2]!;
		} else {
			rgb[i * 3] = scanlines[i * bpp]!;
			rgb[i * 3 + 1] = scanlines[i * bpp + 1]!;
			rgb[i * 3 + 2] = scanlines[i * bpp + 2]!;
		}
	}
	return { width, height, rgb };
}

describe('OG card generation contract', () => {
	it('generates every committed card as a 1200x630 PNG and keeps service rows inside the 80px margin', () => {
		const output = mkdtempSync(join(tmpdir(), 'yesid-og-safe-area-'));
		try {
			const result = spawnSync('bun', [join(WEB_ROOT, 'scripts/generate-og-cards.ts'), '--out', output], {
				cwd: REPO_ROOT,
				encoding: 'utf8',
			});
			expect(result.status, result.stderr).toBe(0);

			for (const locale of ['en', 'fr', 'es'] as const) {
				const suffix = locale === 'en' ? '' : `.${locale}`;
				const { width, height, rgb } = decodePng(readFileSync(join(output, `routes/services${suffix}.png`)));
				expect([width, height]).toEqual([1200, 630]);

				let rightmost = -1;
				for (let y = 250; y < 460; y += 1) {
					for (let x = 776; x < width; x += 1) {
						const offset = (y * width + x) * 3;
						if (closeToMuted(rgb[offset]!, rgb[offset + 1]!, rgb[offset + 2]!)) {
							rightmost = Math.max(rightmost, x);
						}
					}
				}
				expect(rightmost, `${locale} rightmost muted pixel`).toBeGreaterThan(776);
				expect(rightmost, `${locale} rightmost muted pixel`).toBeLessThan(1120);
			}

			const generatedFiles = filesUnder(output).sort();
			expect(generatedFiles).toEqual(filesUnder(join(WEB_ROOT, 'static/og')).sort());
			for (const relativePath of generatedFiles) {
				const generatedPath = join(output, relativePath);
				expect(statSync(generatedPath).size, `${relativePath} byte budget`).toBeLessThan(150_000);
				const bytes = readFileSync(generatedPath);
				expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), relativePath).toBe(true);
				expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], relativePath).toEqual([1200, 630]);
			}
		} finally {
			rmSync(output, { recursive: true, force: true });
		}
	}, 30_000);
});
