// Pure helpers for Block Editor (Editor.js) documents that require HTML sanitization.
// Dependency-free text helpers live in ./text.ts so browser bundles do not pull sanitize-html.

import sanitizeHtml from 'sanitize-html';
import type {
	BlockEditorBlock,
	BlockEditorDoc,
	NestedListItem,
} from '../types/blocks';
import { kebabSlug, stripHtml } from './text';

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

/**
 * Serialize an Editor.js document to an HTML string.
 * Table cells pass through the shared inline allowlist; code blocks escape entities.
 */
export function serializeBlocksToHtml(doc: BlockEditorDoc): string {
	const counts = new Map<string, number>();
	return doc.blocks.map((block) => blockHtml(block, counts)).join('');
}

function blockHtml(block: BlockEditorBlock, counts: Map<string, number>): string {
	switch (block.type) {
		case 'table': {
			const rows = block.data.content.map((row, index) => {
				const heading = block.data.withHeadings && index === 0;
				return `<tr>${row
					.map((cell, column) => {
						const scope = heading ? 'col' : block.data.withRowHeadings && column === 0 ? 'row' : '';
						const tag = scope ? 'th' : 'td';
						return `<${tag}${scope ? ` scope="${scope}"` : ''}>${sanitizeTableCell(cell)}</${tag}>`;
					})
					.join('')}</tr>`;
			});
			const head = block.data.withHeadings && rows.length ? `<thead>${rows.shift()}</thead>` : '';
			return `<table>${head}<tbody>${rows.join('')}</tbody></table>`;
		}
		case 'header': {
			const plain = stripHtml(block.data.text);
			const baseId = kebabSlug(plain);
			const seen = counts.get(baseId) ?? 0;
			counts.set(baseId, seen + 1);
			const id = seen === 0 ? baseId : `${baseId}-${seen + 1}`;
			const anchor = baseId
				? `<a class="heading-anchor" href="#${id}" aria-labelledby="${id}">#</a>`
				: '';
			return `<h${block.data.level} id="${id}">${block.data.text}${anchor}</h${block.data.level}>`;
		}
		case 'paragraph':
			return `<p>${block.data.text}</p>`;
		case 'code':
			return `<pre><code>${escapeText(block.data.code)}</code></pre>`;
		case 'quote': {
			const cite = block.data.caption ? `<cite>${block.data.caption}</cite>` : '';
			return `<blockquote><p>${block.data.text}</p>${cite}</blockquote>`;
		}
		case 'nestedlist':
			return renderList(block.data.style, block.data.items);
		case 'image':
			return `<img src="${escapeAttr(block.data.file.url)}" alt="${escapeAttr(block.data.caption)}">`;
		case 'delimiter':
			return '<hr>';
		default:
			return '';
	}
}

function renderList(style: 'unordered' | 'ordered', items: NestedListItem[]): string {
	const tag = style === 'unordered' ? 'ul' : 'ol';
	const inner = items
		.map((item) => {
			let html = `<li>${item.content}`;
			if (item.items.length > 0) {
				html += renderList(style, item.items);
			}
			html += '</li>';
			return html;
		})
		.join('');
	return `<${tag}>${inner}</${tag}>`;
}

function escapeText(s: string): string {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
	return escapeText(s).replace(/"/g, '&quot;');
}
