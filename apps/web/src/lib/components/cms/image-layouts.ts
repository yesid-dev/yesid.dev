import type { BlockEditorBlock, ImageBlock } from '@repo/shared';

/** Every group holds at least one block; a `beside` group starts with its image. */
type Group =
	| { kind: 'single' | 'row'; blocks: [BlockEditorBlock, ...BlockEditorBlock[]] }
	| { kind: 'beside'; blocks: [ImageBlock, BlockEditorBlock] };

/** Consume only explicit adjacent layouts, retaining source and reading order. */
export function groupImageLayouts(blocks: readonly BlockEditorBlock[]): Group[] {
	const groups: Group[] = [];
	const isRowImage = (block?: BlockEditorBlock) => block?.type === 'image' && block.data.layout === 'row';
	const rest = [...blocks];
	for (let block = rest.shift(); block; block = rest.shift()) {
		const next = rest[0];
		if (isRowImage(block)) {
			const end = rest.findIndex((following) => !isRowImage(following));
			groups.push({ kind: 'row', blocks: [block, ...rest.splice(0, end < 0 ? rest.length : end)] });
		} else if (block.type === 'image' && block.data.layout === 'beside' &&
			next && ['table', 'paragraph', 'nestedlist'].includes(next.type)) {
			rest.shift();
			groups.push({ kind: 'beside', blocks: [block, next] });
		} else groups.push({ kind: 'single', blocks: [block] });
	}
	return groups;
}
