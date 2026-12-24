import { describe, expect, it } from 'bun:test';
import { BlockEditorDocSchema } from '../schemas/blocks';

const document = (data: Record<string, unknown>) => ({
	time: 0,
	version: '2.31.2',
	blocks: [
		{
			id: 'comparison',
			type: 'table',
			data: { withHeadings: true, content: [['Project', 'Choice'], ['<b>Site</b>', 'Static']], ...data },
		},
	],
});

describe('authored table row headings', () => {
	it.each([true, false, undefined])('keeps the row-heading option %s', (withRowHeadings) => {
		const doc = document({ withRowHeadings });
		expect(BlockEditorDocSchema.parse(doc)).toEqual(doc as never);
	});

	it.each(['true', 1, null])('rejects the non-boolean row-heading option %s', (withRowHeadings) => {
		expect(BlockEditorDocSchema.safeParse(document({ withRowHeadings })).success).toBe(false);
	});
});
