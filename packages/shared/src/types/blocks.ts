import type { z } from 'zod';
import type {
	BlockEditorBlockSchema,
	BlockEditorDocSchema,
	CodeBlockSchema,
	DelimiterBlockSchema,
	HeaderBlockSchema,
	ImageBlockFileSchema,
	ImageBlockSchema,
	LocalizedBlockEditorDocSchema,
	NestedListBlockSchema,
	NestedListItem,
	ParagraphBlockSchema,
	QuoteBlockSchema,
	TableBlockSchema,
} from '../schemas/blocks';

export type { NestedListItem };

export type HeaderBlock = z.infer<typeof HeaderBlockSchema>;
export type ParagraphBlock = z.infer<typeof ParagraphBlockSchema>;
export type NestedListBlock = z.infer<typeof NestedListBlockSchema>;
export type CodeBlock = z.infer<typeof CodeBlockSchema>;
export type QuoteBlock = z.infer<typeof QuoteBlockSchema>;
export type ImageBlockFile = z.infer<typeof ImageBlockFileSchema>;
export type ImageBlock = z.infer<typeof ImageBlockSchema>;
export type TableBlock = z.infer<typeof TableBlockSchema>;
export type DelimiterBlock = z.infer<typeof DelimiterBlockSchema>;

export type BlockEditorBlock = z.infer<typeof BlockEditorBlockSchema>;
export type BlockEditorDoc = z.infer<typeof BlockEditorDocSchema>;
export type LocalizedBlockEditorDoc = z.infer<typeof LocalizedBlockEditorDocSchema>;

/** TOC heading entry emitted by extractHeadings and consumed by live TOC surfaces. */
export interface TocHeading {
	id: string;
	text: string;
	level: 1 | 2 | 3 | 4 | 5 | 6;
}
