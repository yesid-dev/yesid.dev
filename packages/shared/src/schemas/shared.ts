import { z } from 'zod';

export const LocalizedStringSchema = z.object({
	/** English is required and must contain non-whitespace content; fr/es may use the locale fallback. */
	en: z
		.string()
		.refine((s) => s.trim().length > 0, {
			message: 'LocalizedString.en is required and must contain non-whitespace content',
		}),
	fr: z.string().optional(),
	es: z.string().optional(),
});

export const LocaleSchema = z.enum(['en', 'fr', 'es']);

/** One generated variant file: rendered width and static path. */
export const MediaVariantSourceSchema = z.object({
	width: z.number().positive(),
	path: z.string().min(1),
});

/** Variant record for one mirrored asset, keyed by its original static path. */
export const MediaVariantEntrySchema = z.object({
	/** Intrinsic pixel size of the original asset (for width/height attrs). */
	width: z.number().positive(),
	height: z.number().positive(),
	/** WebP variants in ascending width; the original file stays the fallback. */
	variants: z.array(MediaVariantSourceSchema).readonly(),
});

export type Locale = z.infer<typeof LocaleSchema>;
export type LocalizedString = z.infer<typeof LocalizedStringSchema>;
export type MediaVariantSource = z.infer<typeof MediaVariantSourceSchema>;
export type MediaVariantEntry = z.infer<typeof MediaVariantEntrySchema>;
