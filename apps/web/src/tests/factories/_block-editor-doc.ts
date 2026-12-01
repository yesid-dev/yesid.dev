// Handwritten paragraph defaults satisfy the block-editor discriminated union.

import type { BlockEditorDoc } from '@repo/shared';
import type { LocalizedBlockEditorDoc } from '#lib/types.ts';

let blockSeq = 0;

/**
 * Build a minimal valid BlockEditorDoc: one paragraph block.
 * Pass `text` to override the paragraph content.
 */
export function blockEditorDoc(text = `Sample paragraph ${++blockSeq}.`): BlockEditorDoc {
	const id = `blk${String(++blockSeq).padStart(7, '0')}`;
	return {
		time: 1_736_899_200_000,
		blocks: [
			{
				id,
				type: 'paragraph',
				data: { text },
			},
		],
		version: '2.31.2',
	};
}

/**
 * Build a LocalizedBlockEditorDoc with `en`, `fr`, and `es` populated.
 */
export function localizedBlockEditorDoc(seed = ++blockSeq): LocalizedBlockEditorDoc {
	return {
		en: blockEditorDoc(`English sample paragraph ${seed}.`),
		fr: blockEditorDoc(`Paragraphe exemple ${seed}.`),
		es: blockEditorDoc(`Parrafo de ejemplo ${seed}.`),
	};
}
