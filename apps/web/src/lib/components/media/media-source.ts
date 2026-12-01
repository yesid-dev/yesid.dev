import type { ImageBlockFile } from '@repo/shared';
import type { Theme } from '@yesid/ui/state';
import { assetImage, type AssetImageSource } from '#lib/directus/assets.ts';
import type { GalleryImage } from '#lib/projects/project-images.ts';

export function resolveThemeMedia<T>(activeTheme: Theme, darkValue: T, lightValue?: T): T {
	return activeTheme === 'light' && lightValue ? lightValue : darkValue;
}

export function isPortraitFile(file: ImageBlockFile): boolean {
	return (file.height ?? 0) > (file.width ?? Infinity);
}

export function imageFileSource(file: ImageBlockFile, preset: string): AssetImageSource {
	return file.fileId ? assetImage(file.fileId, preset) : { src: file.url };
}

export function galleryImageSource(
	image: GalleryImage,
	activeTheme: Theme,
	preset: string,
): AssetImageSource {
	const file = image.captureTheme
		? image.data.file
		: resolveThemeMedia(activeTheme, image.data.file, image.data.variants?.light);
	return imageFileSource(file, preset);
}
