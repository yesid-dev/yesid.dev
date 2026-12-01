// Server-side code highlighting and table pre-sanitization tests.

import { describe, expect, it } from 'vitest';
import type { BlockEditorDoc } from '@repo/shared';
import {
	collectCodeHighlights,
	highlightFence,
	prepareTableBlocks,
	prepareTableBlocksForDocs,
} from './code-highlights';

const doc = (blocks: BlockEditorDoc['blocks']): BlockEditorDoc => ({
	time: 1700000000000,
	version: '2.31.2',
	blocks,
});

describe('collectCodeHighlights', () => {
	it('highlights fenced code blocks keyed by block id', async () => {
		const highlights = await collectCodeHighlights([
			doc([
				{ id: 'c-sql', type: 'code', data: { code: '```sql\nSELECT 1;\n```' } },
				{ id: 'p-1', type: 'paragraph', data: { text: 'prose' } },
			]),
		]);
		expect(Object.keys(highlights)).toEqual(['c-sql']);
		expect(highlights['c-sql']).not.toBe('SELECT 1;');
		expect(highlights['c-sql']).toContain('SELECT');
	});

	it('memoizes identical fences across repeated calls', async () => {
		const fence = '```ts\nexport const answer = 42;\n```';
		const first = highlightFence(fence);
		const second = highlightFence(fence);
		expect(second).toBe(first);
		expect(await first).toContain('answer');
	});

	it('skips mermaid fences because MermaidDiagram renders those client-side', async () => {
		const highlights = await collectCodeHighlights([
			doc([{ id: 'm-1', type: 'code', data: { code: 'mermaid\nflowchart LR\n  a --> b' } }]),
		]);
		expect(highlights).toEqual({});
	});

	it('tolerates sparse doc lists (absent optional docs)', async () => {
		expect(await collectCodeHighlights([undefined, null])).toEqual({});
	});
});

describe('prepareTableBlocks', () => {
	it('sanitizes cells and detects standalone links strictly on the server', () => {
		const tableDoc = doc([
			{
				id: 't-1',
				type: 'table',
				data: {
					withHeadings: true,
					content: [
						['Column', 'Link'],
						[
							'<b>Safe</b><script>alert(1)</script>',
							'<strong><a href="https://yesid.dev">Open</a></strong>',
						],
						[
							'Visit <a href="https://yesid.dev">yesid.dev</a> today',
							'<a href="javascript:alert(1)">Bad</a>',
						],
					],
				},
			},
		]);

		const prepared = prepareTableBlocks(tableDoc);
		expect(prepared['t-1']).toEqual([
			[
				{ html: 'Column', standalone: false },
				{ html: 'Link', standalone: false },
			],
			[
				{ html: '<b>Safe</b>', standalone: false },
				{ html: '<strong><a href="https://yesid.dev">Open</a></strong>', standalone: true },
			],
			[
				{ html: 'Visit <a href="https://yesid.dev">yesid.dev</a> today', standalone: false },
				{ html: '<a>Bad</a>', standalone: false },
			],
		]);
	});

	it('merges table blocks across sparse docs', () => {
		expect(prepareTableBlocksForDocs([undefined, null])).toEqual({});
	});
});
