import { sanitizeTableCell, type BlockEditorDoc } from '@repo/shared';
import { highlight } from '@yesid/seo-kit/highlight';
import { parseDocument } from 'htmlparser2';
import { parseCodeFence } from '#lib/utils/code-fences.ts';

/** block.id -> highlighted markup for that block's fence body. */
export type CodeHighlights = Readonly<Record<string, string>>;

export type PreparedTableCell = {
	readonly html: string;
	readonly standalone: boolean;
};

export type PreparedTables = Readonly<Record<string, readonly (readonly PreparedTableCell[])[]>>;

const INLINE_WRAPPERS = new Set(['b', 'strong', 'i', 'em', 'u', 'code']);

function isStandaloneLink(html: string): boolean {
	let nodes = parseDocument(html).children;
	while (true) {
		const content = nodes.filter((node) => node.type !== 'text' || node.data.trim());
		if (content.length !== 1 || content[0].type !== 'tag') return false;
		const element = content[0];
		if (element.name === 'a') return Boolean(element.attribs.href);
		if (!INLINE_WRAPPERS.has(element.name)) return false;
		nodes = element.children;
	}
}

/** Pre-sanitize every table block in one BlockEditorDoc strictly on the server. */
export function prepareTableBlocks(doc: BlockEditorDoc): PreparedTables {
	return prepareTableBlocksForDocs([doc]);
}

/** Pre-sanitize every table block across a list of BlockEditorDocs strictly on the server. */
export function prepareTableBlocksForDocs(
	docs: ReadonlyArray<BlockEditorDoc | null | undefined>,
): PreparedTables {
	const tables: Record<string, readonly (readonly PreparedTableCell[])[]> = {};
	for (const block of docs.flatMap((doc) => doc?.blocks ?? [])) {
		if (block.type !== 'table') continue;
		tables[block.id] = block.data.content.map((row) =>
			row.map((cell) => {
				const html = sanitizeTableCell(cell);
				return { html, standalone: isStandaloneLink(html) };
			}),
		);
	}
	return tables;
}

const fenceHighlightCache = new Map<string, Promise<string | undefined>>();

/**
 * Highlighted markup for a fence, memoized by normalized language and body.
 * Returns undefined for Mermaid fences, which MermaidDiagram renders in the browser.
 */
export function highlightFence(code: string): Promise<string | undefined> {
	const parsed = parseCodeFence(code);
	if (parsed.kind !== 'code') return Promise.resolve(undefined);
	const key = `${parsed.normalizedLanguage ?? ''}\0${parsed.body}`;
	let pending = fenceHighlightCache.get(key);
	if (!pending) {
		pending = highlight(parsed.body, parsed.normalizedLanguage).catch((err) => {
			fenceHighlightCache.delete(key);
			throw err;
		});
		fenceHighlightCache.set(key, pending);
	}
	return pending;
}

/**
 * Highlights every `code` block in the docs this page renders in parallel.
 * Pass only the resolveLocale-picked variants so block ids never collide across locales.
 */
export async function collectCodeHighlights(
	docs: ReadonlyArray<BlockEditorDoc | null | undefined>,
): Promise<CodeHighlights> {
	const codeBlocks = docs
		.flatMap((doc) => doc?.blocks ?? [])
		.filter((block) => block.type === 'code');

	const resolved = await Promise.all(
		codeBlocks.map(async (block) => [block.id, await highlightFence(block.data.code)] as const),
	);

	const highlights: Record<string, string> = {};
	for (const [id, html] of resolved) {
		if (html !== undefined) highlights[id] = html;
	}
	return highlights;
}
