// CMS media URL helper. Generated content keeps Directus file UUIDs as the editing
// identity while media-assets.ts maps known UUIDs to static mirrored files. In dev,
// unknown IDs fall back to PUBLIC_DIRECTUS_URL; in production, unknown IDs fail loud.
// Preset keys end with `-<width>` (e.g. `hero-1200`, `card-600`, `thumb-240`, `og-1200`).

import { dev } from '$app/env';
import { PUBLIC_DIRECTUS_URL } from '$app/env/public';
import { mirroredMediaAssets } from '#lib/content/media-assets.ts';
import { mediaVariants } from '#lib/content/media-variants.ts';
import type { MediaVariantEntry } from '#lib/types.ts';
import { variantImage } from '#lib/utils/variant-image.ts';

export type AssetPreset =
	| 'hero-1200'
	| 'card-600'
	| 'thumb-240'
	| 'og-1200'
	| (string & {});

/** Responsive image source derived from mirrored variants or dev Directus presets. */
export interface AssetImageSource {
	src: string;
	srcset?: string;
	width?: number;
	height?: number;
}

export interface AssetHelpers {
	asset(id: string, preset?: AssetPreset): string;
	buildSrcSet(id: string, presets: readonly AssetPreset[]): string;
	assetImage(id: string, preset?: AssetPreset): AssetImageSource;
}

export interface CreateAssetsOptions {
	mirroredAssets?: Readonly<Record<string, string>>;
	variants?: Readonly<Record<string, MediaVariantEntry>>;
	allowDirectusFallback?: boolean;
}

export function createAssets(baseUrl: string, options: CreateAssetsOptions = {}): AssetHelpers {
	const base = baseUrl.replace(/\/+$/, '');
	const mirrors = options.mirroredAssets ?? {};
	const variants = options.variants ?? {};
	const allowDirectusFallback = options.allowDirectusFallback ?? true;

	const asset: AssetHelpers['asset'] = (id, preset) => {
		const mirrored = mirrors[id];
		if (mirrored) return mirrored;
		if (!allowDirectusFallback) {
			throw new Error(
				`[assets] no mirrored media asset for "${id}" and Directus fallback is disabled.`,
			);
		}
		if (!base) {
			throw new Error(
				'[assets] PUBLIC_DIRECTUS_URL is unset and the requested media asset is not mirrored.',
			);
		}
		const path = `${base}/assets/${encodeURIComponent(id)}`;
		return preset ? `${path}?key=${preset}` : path;
	};

	const buildSrcSet: AssetHelpers['buildSrcSet'] = (id, presets) =>
		presets
			.map((preset) => {
				const width = parsePresetWidth(preset);
				const url = asset(id, preset);
				return width > 0 ? `${url} ${width}w` : url;
			})
			.join(', ');

	const assetImage: AssetHelpers['assetImage'] = (id, preset) => {
		const mirrored = mirrors[id];
		if (mirrored) return variantImage(mirrored, variants);
		return {
			src: asset(id, preset),
			srcset: buildSrcSet(id, ['thumb-240', 'card-600', 'hero-1200']),
		};
	};

	return { asset, buildSrcSet, assetImage };
}

function parsePresetWidth(preset: string): number {
	const match = preset.match(/-(\d+)$/);
	return match ? Number(match[1]) : 0;
}

let cachedDefault: AssetHelpers | null = null;

function defaultAssets(): AssetHelpers {
	if (cachedDefault) return cachedDefault;
	cachedDefault = createAssets(PUBLIC_DIRECTUS_URL, {
		allowDirectusFallback: dev,
		mirroredAssets: mirroredMediaAssets,
		variants: mediaVariants,
	});
	return cachedDefault;
}

export const asset: AssetHelpers['asset'] = (id, preset) =>
	defaultAssets().asset(id, preset);

export const buildSrcSet: AssetHelpers['buildSrcSet'] = (id, presets) =>
	defaultAssets().buildSrcSet(id, presets);

export const assetImage: AssetHelpers['assetImage'] = (id, preset) =>
	defaultAssets().assetImage(id, preset);
