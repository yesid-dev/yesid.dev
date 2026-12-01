import { z } from 'zod';

/** Recursive list item shape kept explicit so the lazy Zod schema stays typed. */
export interface NestedListItem {
	content: string;
	items: NestedListItem[];
}

export const HeaderBlockSchema = z.object({
	id: z.string(),
	type: z.literal('header'),
	data: z.object({
		text: z.string(),
		level: z.union([
			z.literal(1),
			z.literal(2),
			z.literal(3),
			z.literal(4),
			z.literal(5),
			z.literal(6),
		]),
	}),
});

export const ParagraphBlockSchema = z.object({
	id: z.string(),
	type: z.literal('paragraph'),
	data: z.object({
		text: z.string(),
	}),
});

export const NestedListItemSchema: z.ZodType<NestedListItem> = z.lazy(() =>
	z.object({
		content: z.string(),
		items: z.array(NestedListItemSchema),
	}),
);

export const NestedListBlockSchema = z.object({
	id: z.string(),
	type: z.literal('nestedlist'),
	data: z.object({
		style: z.enum(['unordered', 'ordered']),
		items: z.array(NestedListItemSchema),
	}),
});

export const CodeBlockSchema = z.object({
	id: z.string(),
	type: z.literal('code'),
	data: z.object({
		code: z.string(),
	}),
});

export const QuoteBlockSchema = z.object({
	id: z.string(),
	type: z.literal('quote'),
	data: z.object({
		text: z.string(),
		caption: z.string(),
		alignment: z.enum(['left', 'center', 'right']),
	}),
});

export const ImageBlockFileSchema = z.object({
	fileId: z.string(),
	fileURL: z.string(),
	url: z.string(),
	width: z.number().optional(),
	height: z.number().optional(),
	size: z.string().optional(),
	name: z.string().optional(),
	title: z.string().optional(),
	extension: z.string().optional(),
});

export const ImageBlockSchema = z.object({
	id: z.string(),
	type: z.literal('image'),
	data: z.object({
		file: ImageBlockFileSchema,
		layout: z.enum(['row', 'beside']).optional(),
		showBothThemes: z.boolean().optional(),
		variants: z
			.object({
				light: ImageBlockFileSchema.optional(),
			})
			.optional(),
		caption: z.string(),
		withBorder: z.boolean(),
		withBackground: z.boolean(),
		stretched: z.boolean(),
	}),
});

export const TableBlockSchema = z.object({
	id: z.string(),
	type: z.literal('table'),
	data: z.object({
		withHeadings: z.boolean(),
		withRowHeadings: z.boolean().optional(),
		stretched: z.boolean().optional(),
		content: z.array(z.array(z.string())),
	}),
});

export const DelimiterBlockSchema = z.object({
	id: z.string(),
	type: z.literal('delimiter'),
	data: z.record(z.string(), z.never()),
});

export const BlockEditorBlockSchema = z.discriminatedUnion('type', [
	HeaderBlockSchema,
	ParagraphBlockSchema,
	NestedListBlockSchema,
	CodeBlockSchema,
	QuoteBlockSchema,
	ImageBlockSchema,
	TableBlockSchema,
	DelimiterBlockSchema,
]);

export const BlockEditorDocSchema = z.object({
	time: z.number(),
	blocks: z.array(BlockEditorBlockSchema),
	version: z.string(),
});

export const LocalizedBlockEditorDocSchema = z.object({
	en: BlockEditorDocSchema,
	fr: BlockEditorDocSchema.optional(),
	es: BlockEditorDocSchema.optional(),
});
