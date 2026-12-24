// Pure helpers for Block Editor (Editor.js) documents that require HTML sanitization.
// Dependency-free text helpers live in ./text.ts so browser bundles do not pull sanitize-html.

import sanitizeHtml from 'sanitize-html';
import type {
	BlockEditorBlock,
	BlockEditorDoc,
	NestedListItem,
} from '../types/blocks';
import { stripHtml } from './text';

/** Inline marks supported by the CMS; shared by table HTML and Svelte output. */
export function sanitizeTableCell(html: string): string {
	return sanitizeHtml(html, {
		allowedTags: ['b', 'strong', 'i', 'em', 'a', 'u', 'code', 'br'],
		allowedAttributes: { a: ['href', 'title'] },
		allowedSchemes: ['http', 'https', 'mailto', 'tel'],
		allowProtocolRelative: false,
	});
}

/**
 * Sanitize every table block cell in a Block Editor document immutably.
 * Non-table blocks and already-clean documents are preserved without copying.
 */
export function sanitizeDocTables(doc: BlockEditorDoc): BlockEditorDoc {
	let changed = false;
	const blocks = doc.blocks.map((block) => {
		if (block.type !== 'table') return block;
		let tableChanged = false;
		const content = block.data.content.map((row) =>
			row.map((cell) => {
				const clean = sanitizeTableCell(cell);
				if (clean !== cell) tableChanged = true;
				return clean;
			}),
		);
		if (!tableChanged) return block;
		changed = true;
		return { ...block, data: { ...block.data, content } };
	});
	return changed ? { ...doc, blocks } : doc;
}

/**
 * Walk an Editor.js doc and concatenate all plain text content.
 * Block boundaries become single spaces; delimiters are skipped and images
 * contribute their caption only.
 */
export function extractText(doc: BlockEditorDoc): string {
	const parts: string[] = [];
	for (const block of doc.blocks) {
		const text = blockText(block);
		if (text) parts.push(text);
	}
	return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function blockText(block: BlockEditorBlock): string {
	switch (block.type) {
		case 'table':
			return block.data.content.flat().map((cell) => stripHtml(sanitizeTableCell(cell))).join(' ');
		case 'header':
			return stripHtml(block.data.text);
		case 'paragraph':
			return stripHtml(block.data.text);
		case 'code':
			return block.data.code;
		case 'quote': {
			const text = stripHtml(block.data.text);
			const caption = block.data.caption ? stripHtml(block.data.caption) : '';
			return caption ? `${text} ${caption}` : text;
		}
		case 'nestedlist':
			return nestedListText(block.data.items);
		case 'image':
			return block.data.caption ? stripHtml(block.data.caption) : '';
		case 'delimiter':
			return '';
		default:
			return '';
	}
}

function nestedListText(items: NestedListItem[]): string {
	const parts: string[] = [];
	for (const item of items) {
		parts.push(stripHtml(item.content));
		if (item.items.length > 0) {
			parts.push(nestedListText(item.items));
		}
	}
	return parts.join(' ');
}
