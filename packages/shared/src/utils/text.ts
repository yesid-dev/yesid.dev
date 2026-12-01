import type { BlockEditorDoc, TocHeading } from '../types/blocks';

/**
 * Slugify a heading or label into kebab-case ASCII.
 * Used for deterministic heading ids in BlockRenderer and extractHeadings.
 */
export function kebabSlug(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9\s-]/g, '')
		.trim()
		.replace(/[\s-]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/**
 * Strip inline HTML tags and decode common entities from Editor.js text fields.
 */
export function stripHtml(html: string): string {
	return html
		.replace(/<[^>]*>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ');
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
