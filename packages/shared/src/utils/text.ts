import type { BlockEditorDoc, TocHeading } from '../types/blocks';

const HTML_ENTITIES: Readonly<Record<string, string>> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&nbsp;': ' ',
};
const HTML_ENTITY_RE = /&(amp|lt|gt|quot|#39|nbsp);/g;

/**
 * Slugify a heading or label into kebab-case ASCII.
 * Used for deterministic heading ids in BlockRenderer and extractHeadings.
 */
export function kebabSlug(text: string): string {
	const collapsed = text
		.toLowerCase()
		.replace(/[^a-z0-9\s-]/g, '')
		.trim()
		.replace(/[\s-]+/g, '-');
	let start = 0;
	let end = collapsed.length;
	while (start < end && collapsed[start] === '-') start++;
	while (end > start && collapsed[end - 1] === '-') end--;
	return collapsed.slice(start, end);
}

/**
 * Strip inline HTML tags and decode common entities from Editor.js text fields.
 * Plain-text output only; never inject the return value as raw HTML.
 */
export function stripHtml(html: string): string {
	let plain = '';
	let cursor = 0;
	while (cursor < html.length) {
		const open = html.indexOf('<', cursor);
		if (open === -1) {
			plain += html.slice(cursor);
			break;
		}
		plain += html.slice(cursor, open);
		const close = html.indexOf('>', open + 1);
		if (close === -1) {
			plain += html.slice(open);
			break;
		}
		cursor = close + 1;
	}
	return plain.replace(HTML_ENTITY_RE, (entity) => HTML_ENTITIES[entity] ?? entity);
}

/**
 * Count whitespace-separated tokens. Returns 0 for empty or whitespace-only text.
 */
export function wordCount(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

/**
 * Reading-time estimate in minutes. Default 200 WPM, minimum 1 minute.
 */
export function readingTime(words: number, wpm = 200): number {
	if (words <= 0) return 1;
	return Math.max(1, Math.ceil(words / wpm));
}

/**
 * Walk a Block Editor document and emit a flat TOC with deterministic ids.
 * Duplicate slugs receive -2, -3, ... suffixes.
 */
export function extractHeadings(doc: BlockEditorDoc): readonly TocHeading[] {
	const out: TocHeading[] = [];
	const counts = new Map<string, number>();
	for (const block of doc.blocks) {
		if (block.type !== 'header') continue;
		const text = stripHtml(block.data.text);
		const baseId = kebabSlug(text);
		const seen = counts.get(baseId) ?? 0;
		counts.set(baseId, seen + 1);
		const id = seen === 0 ? baseId : `${baseId}-${seen + 1}`;
		out.push({ id, text, level: block.data.level });
	}
	return out;
}
