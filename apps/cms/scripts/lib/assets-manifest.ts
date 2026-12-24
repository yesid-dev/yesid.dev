/** Retained schema and validation for the asset inventory and committed mirrors. */
import { z } from 'zod';

const AssetEntrySchema = z.object({
	legacyPath: z.string().min(1),
	sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
	folder: z.string().min(1),
	title: z.string().min(1),
	description: z.string().min(1),
});

export const AssetsManifestSchema = z.object({
	description: z.string().min(1),
	sourceRoot: z.string().min(1),
	folders: z.record(z.string().min(1), z.string().min(1)),
	assets: z.array(AssetEntrySchema).min(1),
});

export type AssetsManifest = z.infer<typeof AssetsManifestSchema>;

/** Parse + validate the manifest; throws on shape drift. */
export function parseManifest(json: unknown): AssetsManifest {
	return AssetsManifestSchema.parse(json);
}
