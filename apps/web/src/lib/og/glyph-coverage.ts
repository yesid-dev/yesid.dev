import { readFileSync } from 'node:fs';

export interface GlyphMetric {
	readonly advance: number;
	readonly empty: boolean;
	readonly xMin: number;
	readonly yMin: number;
	readonly xMax: number;
	readonly yMax: number;
}

export interface TextBounds {
	readonly left: number;
	readonly right: number;
	readonly ascent: number;
	readonly descent: number;
}

export interface ParsedTtfFont {
	readonly family: string;
	readonly weight: number;
	readonly unitsPerEm: number;
	glyphId(code: number): number;
	glyphMetric(gid: number): GlyphMetric;
	measureBounds(text: string, tracking?: number): TextBounds;
}

type CmapLookup = (code: number) => number;
type PairSubtable = (first: number, second: number) => number | undefined;

// eslint-disable-next-line no-control-regex
const XML_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu;

function readTableDirectory(data: Buffer): Map<string, number> {
	const tables = new Map<string, number>();
	const count = data.readUInt16BE(4);
	for (let i = 0; i < count; i += 1) {
		const entry = 12 + i * 16;
		tables.set(data.toString('ascii', entry, entry + 4), data.readUInt32BE(entry + 8));
	}
	return tables;
}

function readFontFamily(data: Buffer, nameOffset: number | undefined): string {
	if (nameOffset === undefined) return '';
	const count = data.readUInt16BE(nameOffset + 2);
	const stringBase = nameOffset + data.readUInt16BE(nameOffset + 4);
	let legacy = '';
	for (let i = 0; i < count; i += 1) {
		const record = nameOffset + 6 + i * 12;
		const platform = data.readUInt16BE(record);
		const nameId = data.readUInt16BE(record + 6);
		if (nameId !== 1 && nameId !== 16) continue;
		const length = data.readUInt16BE(record + 8);
		const offset = stringBase + data.readUInt16BE(record + 10);
		let value = '';
		if (platform === 3 || platform === 0) {
			for (let j = 0; j < length; j += 2) {
				value += String.fromCharCode(data.readUInt16BE(offset + j));
			}
		} else if (platform === 1) {
			value = data.toString('latin1', offset, offset + length);
		}
		if (!value) continue;
		if (nameId === 16) return value;
		if (!legacy) legacy = value;
	}
	return legacy;
}

function bmpLookup(data: Buffer, offset: number): CmapLookup {
	const count = data.readUInt16BE(offset + 6) / 2;
	return (code) => {
		if (code > 0xffff) return 0;
		for (let index = 0; index < count; index += 1) {
			if (code > data.readUInt16BE(offset + 14 + index * 2)) continue;
			const start = data.readUInt16BE(offset + 16 + count * 2 + index * 2);
			if (code < start) return 0;
			const delta = data.readInt16BE(offset + 16 + count * 4 + index * 2);
			const address = offset + 16 + count * 6 + index * 2;
			const range = data.readUInt16BE(address);
			const glyph = range ? data.readUInt16BE(address + range + (code - start) * 2) : code;
			if (range !== 0 && glyph === 0) return 0;
			return (glyph + delta) & 0xffff;
		}
		return 0;
	};
}

function fullLookup(data: Buffer, offset: number): CmapLookup {
	const groups = data.readUInt32BE(offset + 12);
	return (code) => {
		for (let index = 0; index < groups; index += 1) {
			const group = offset + 16 + index * 12;
			const start = data.readUInt32BE(group);
			if (code < start) return 0;
			if (code <= data.readUInt32BE(group + 4)) return data.readUInt32BE(group + 8) + code - start;
		}
		return 0;
	};
}

function readCmaps(data: Buffer, cmapOffset: number | undefined, file: string): CmapLookup[] {
	const maps: CmapLookup[] = [];
	if (cmapOffset !== undefined) {
		const count = data.readUInt16BE(cmapOffset + 2);
		for (let index = 0; index < count; index += 1) {
			const record = cmapOffset + 4 + index * 8;
			const platform = data.readUInt16BE(record);
			const encoding = data.readUInt16BE(record + 2);
			if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
			const offset = cmapOffset + data.readUInt32BE(record + 4);
			const format = data.readUInt16BE(offset);
			if (format === 4) maps.push(bmpLookup(data, offset));
			if (format === 12) maps.push(fullLookup(data, offset));
		}
	}
	if (!maps.length) throw new Error(`No supported Unicode cmap in OG font ${file}`);
	return maps;
}

function popcount8(mask: number): number {
	let n = 0;
	for (let m = mask & 0xff; m > 0; m &= m - 1) n += 1;
	return n;
}

function valueRecordXAdvanceOffset(format: number): number {
	// ValueRecord fields in bit order: 0x01 XPlacement, 0x02 YPlacement, 0x04 XAdvance.
	if ((format & 0x04) === 0) return -1;
	return popcount8(format & 0x03) * 2;
}

function coverageIndex(data: Buffer, offset: number, glyph: number): number {
	const format = data.readUInt16BE(offset);
	if (format === 1) {
		let lo = 0;
		let hi = data.readUInt16BE(offset + 2) - 1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const g = data.readUInt16BE(offset + 4 + mid * 2);
			if (g === glyph) return mid;
			if (g < glyph) lo = mid + 1;
			else hi = mid - 1;
		}
		return -1;
	}
	if (format === 2) {
		let lo = 0;
		let hi = data.readUInt16BE(offset + 2) - 1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const rec = offset + 4 + mid * 6;
			const start = data.readUInt16BE(rec);
			const end = data.readUInt16BE(rec + 2);
			if (glyph < start) hi = mid - 1;
			else if (glyph > end) lo = mid + 1;
			else return data.readUInt16BE(rec + 4) + (glyph - start);
		}
	}
	return -1;
}

function classDefValue(data: Buffer, offset: number, glyph: number): number {
	const format = data.readUInt16BE(offset);
	if (format === 1) {
		const start = data.readUInt16BE(offset + 2);
		const count = data.readUInt16BE(offset + 4);
		if (glyph >= start && glyph < start + count) {
			return data.readUInt16BE(offset + 6 + (glyph - start) * 2);
		}
		return 0;
	}
	if (format === 2) {
		let lo = 0;
		let hi = data.readUInt16BE(offset + 2) - 1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const rec = offset + 4 + mid * 6;
			const start = data.readUInt16BE(rec);
			const end = data.readUInt16BE(rec + 2);
			if (glyph < start) hi = mid - 1;
			else if (glyph > end) lo = mid + 1;
			else return data.readUInt16BE(rec + 4);
		}
	}
	return 0;
}

function parsePairSubtable(data: Buffer, offset: number): PairSubtable | null {
	const format = data.readUInt16BE(offset);
	const covOffset = offset + data.readUInt16BE(offset + 2);
	const vf1 = data.readUInt16BE(offset + 4);
	const vf2 = data.readUInt16BE(offset + 6);
	const xAdv1 = valueRecordXAdvanceOffset(vf1);
	if (xAdv1 < 0) return null;
	const size1 = popcount8(vf1) * 2;
	const size2 = popcount8(vf2) * 2;

	if (format === 1) {
		const pairRecordSize = 2 + size1 + size2;
		return (first, second) => {
			const covIdx = coverageIndex(data, covOffset, first);
			if (covIdx < 0) return undefined;
			const pairSet = offset + data.readUInt16BE(offset + 10 + covIdx * 2);
			let lo = 0;
			let hi = data.readUInt16BE(pairSet) - 1;
			while (lo <= hi) {
				const mid = (lo + hi) >> 1;
				const rec = pairSet + 2 + mid * pairRecordSize;
				const g2 = data.readUInt16BE(rec);
				if (g2 === second) return data.readInt16BE(rec + 2 + xAdv1);
				if (g2 < second) lo = mid + 1;
				else hi = mid - 1;
			}
			return undefined;
		};
	}

	if (format === 2) {
		const classDef1 = offset + data.readUInt16BE(offset + 8);
		const classDef2 = offset + data.readUInt16BE(offset + 10);
		const class2Count = data.readUInt16BE(offset + 14);
		const class2RecordSize = size1 + size2;
		const class1RecordSize = class2Count * class2RecordSize;
		const matrixStart = offset + 16;
		return (first, second) => {
			if (coverageIndex(data, covOffset, first) < 0) return undefined;
			const c1 = classDefValue(data, classDef1, first);
			const c2 = classDefValue(data, classDef2, second);
			if (c2 >= class2Count) return undefined;
			return data.readInt16BE(matrixStart + c1 * class1RecordSize + c2 * class2RecordSize + xAdv1);
		};
	}

	return null;
}

/**
 * Parse GPOS `kern` PairPos lookups (including ExtensionPos type 9) so pure-JS
 * width measurement matches rustybuzz/resvg shaping to the font unit.
 */
function readGposKerning(data: Buffer, gposOffset: number | undefined): (first: number, second: number) => number {
	if (gposOffset === undefined) return () => 0;
	const featList = gposOffset + data.readUInt16BE(gposOffset + 6);
	const lookupList = gposOffset + data.readUInt16BE(gposOffset + 8);
	const lookupIndices = new Set<number>();

	const featCount = data.readUInt16BE(featList);
	for (let i = 0; i < featCount; i += 1) {
		const rec = featList + 2 + i * 6;
		if (data.toString('ascii', rec, rec + 4) !== 'kern') continue;
		const feature = featList + data.readUInt16BE(rec + 4);
		const count = data.readUInt16BE(feature + 2);
		for (let j = 0; j < count; j += 1) {
			lookupIndices.add(data.readUInt16BE(feature + 4 + j * 2));
		}
	}

	const lookups: PairSubtable[][] = [];
	for (const lookupIndex of [...lookupIndices].sort((a, b) => a - b)) {
		const lookup = lookupList + data.readUInt16BE(lookupList + 2 + lookupIndex * 2);
		const lookupType = data.readUInt16BE(lookup);
		const subCount = data.readUInt16BE(lookup + 4);
		const subtables: PairSubtable[] = [];
		for (let s = 0; s < subCount; s += 1) {
			let subOffset = lookup + data.readUInt16BE(lookup + 6 + s * 2);
			let realType = lookupType;
			if (lookupType === 9) {
				realType = data.readUInt16BE(subOffset + 2);
				subOffset += data.readUInt32BE(subOffset + 4);
			}
			if (realType !== 2) continue;
			const parsed = parsePairSubtable(data, subOffset);
			if (parsed) subtables.push(parsed);
		}
		if (subtables.length) lookups.push(subtables);
	}

	if (!lookups.length) return () => 0;
	const pairCache = new Map<number, number>();
	return (first, second) => {
		const key = (first << 16) | second;
		const cached = pairCache.get(key);
		if (cached !== undefined) return cached;
		let delta = 0;
		for (const subtables of lookups) {
			for (const subtable of subtables) {
				const value = subtable(first, second);
				if (value !== undefined) {
					delta += value;
					break;
				}
			}
		}
		pairCache.set(key, delta);
		return delta;
	};
}

const parsedFontCache = new Map<string, ParsedTtfFont>();

/**
 * Parse a TrueType font once per path for both glyph coverage and pure-JS
 * outline bounding-box measurement (cmap + head + hhea + hmtx + loca + glyf + GPOS kern).
 */
export function loadTtfFont(file: string): ParsedTtfFont {
	const cached = parsedFontCache.get(file);
	if (cached) return cached;

	const data = readFileSync(file);
	const tables = readTableDirectory(data);
	const maps = readCmaps(data, tables.get('cmap'), file);
	const headOffset = tables.get('head');
	const hheaOffset = tables.get('hhea');
	const hmtxOffset = tables.get('hmtx');
	const locaOffset = tables.get('loca');
	const glyfOffset = tables.get('glyf');
	const os2Offset = tables.get('OS/2');
	if (
		headOffset === undefined ||
		hheaOffset === undefined ||
		hmtxOffset === undefined ||
		locaOffset === undefined ||
		glyfOffset === undefined
	) {
		throw new Error(`Missing TrueType metric tables in OG font ${file}`);
	}

	const family = readFontFamily(data, tables.get('name'));
	const weight = os2Offset !== undefined ? data.readUInt16BE(os2Offset + 4) : 400;
	const unitsPerEm = data.readUInt16BE(headOffset + 18);
	const indexToLocFormat = data.readInt16BE(headOffset + 50);
	const numHMetrics = data.readUInt16BE(hheaOffset + 34);
	const lastAdvance = data.readUInt16BE(hmtxOffset + (numHMetrics - 1) * 4);
	const kerning = readGposKerning(data, tables.get('GPOS'));

	const codeToGlyph = new Map<number, number>();
	const glyphCache = new Map<number, GlyphMetric>();

	const glyphId = (code: number): number => {
		const hit = codeToGlyph.get(code);
		if (hit !== undefined) return hit;
		let gid = 0;
		for (const lookup of maps) {
			gid = lookup(code);
			if (gid !== 0) break;
		}
		codeToGlyph.set(code, gid);
		return gid;
	};

	const glyphMetric = (gid: number): GlyphMetric => {
		const hit = glyphCache.get(gid);
		if (hit) return hit;
		const advance = gid < numHMetrics ? data.readUInt16BE(hmtxOffset + gid * 4) : lastAdvance;
		const o0 =
			indexToLocFormat === 1
				? data.readUInt32BE(locaOffset + gid * 4)
				: data.readUInt16BE(locaOffset + gid * 2) * 2;
		const o1 =
			indexToLocFormat === 1
				? data.readUInt32BE(locaOffset + (gid + 1) * 4)
				: data.readUInt16BE(locaOffset + (gid + 1) * 2) * 2;
		let metric: GlyphMetric;
		if (o1 <= o0) {
			metric = { advance, empty: true, xMin: 0, yMin: 0, xMax: 0, yMax: 0 };
		} else {
			const g = glyfOffset + o0;
			metric = {
				advance,
				empty: false,
				xMin: data.readInt16BE(g + 2),
				yMin: data.readInt16BE(g + 4),
				xMax: data.readInt16BE(g + 6),
				yMax: data.readInt16BE(g + 8),
			};
		}
		glyphCache.set(gid, metric);
		return metric;
	};

	const measureBounds = (text: string, tracking = 0): TextBounds => {
		const cleaned = text.replace(XML_CONTROL_CHARS, '');
		let pen = 0;
		let prevGlyph = -1;
		let left = Number.POSITIVE_INFINITY;
		let right = Number.NEGATIVE_INFINITY;
		let ascent = Number.NEGATIVE_INFINITY;
		let descent = Number.NEGATIVE_INFINITY;
		const trackUnits = tracking * unitsPerEm;

		for (const character of cleaned) {
			const gid = glyphId(character.codePointAt(0)!);
			if (prevGlyph >= 0) pen += kerning(prevGlyph, gid);
			const metric = glyphMetric(gid);
			if (!metric.empty) {
				left = Math.min(left, pen + metric.xMin);
				right = Math.max(right, pen + metric.xMax);
				ascent = Math.max(ascent, metric.yMax);
				descent = Math.max(descent, -metric.yMin);
			}
			pen += metric.advance + trackUnits;
			prevGlyph = gid;
		}

		if (!Number.isFinite(left)) return { left: 0, right: 0, ascent: 0, descent: 0 };
		return {
			left: left / unitsPerEm,
			right: right / unitsPerEm,
			ascent: ascent / unitsPerEm,
			descent: descent / unitsPerEm,
		};
	};

	const parsed: ParsedTtfFont = { family, weight, unitsPerEm, glyphId, glyphMetric, measureBounds };
	parsedFontCache.set(file, parsed);
	return parsed;
}

export function createGlyphCoverage(fontFiles: readonly string[]): (text: string) => string[] {
	const fonts = fontFiles.map(loadTtfFont);
	const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
	const supported = new Map<string, boolean>();
	return (text) =>
		[...new Set(Array.from(graphemes.segment(text), ({ segment }) => segment))].filter((segment) => {
			if (/^\s+$/u.test(segment)) return false;
			if (!supported.has(segment)) {
				const codes = Array.from(segment, (character) => character.codePointAt(0)!);
				supported.set(
					segment,
					fonts.some((font) => codes.every((code) => font.glyphId(code) !== 0)),
				);
			}
			return !supported.get(segment);
		});
}
