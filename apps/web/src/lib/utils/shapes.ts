import type { MorphShape } from '@repo/shared';

/**
 * Pick a random shape from the array, never the same as lastIndex.
 * Callers track lastIndex themselves to avoid consecutive duplicates.
 */
export function pickRandomShape(
	shapes: readonly MorphShape[],
	lastIndex = -1,
): { shape: MorphShape; index: number } {
	if (shapes.length === 0) {
		throw new Error('No morph shapes available.');
	}
	let idx: number;
	do {
		idx = Math.floor(Math.random() * shapes.length);
	} while (idx === lastIndex && shapes.length > 1);
	return { shape: shapes[idx]!, index: idx };
}
