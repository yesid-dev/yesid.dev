import { describe, it, expect } from 'vitest';
import { pickRandomShape } from './shapes.js';
import type { MorphShape } from '@repo/shared';

const sampleShapes: readonly MorphShape[] = [
	{ id: 'triangle', label: 'Triangle', path: 'M24 8 L40 38 L8 38 Z', viewbox: '0 0 48 48', sort: 1 },
	{ id: 'circle', label: 'Circle', path: 'M24 8 A16 16 0 1 1 23.99 8 Z', viewbox: '0 0 48 48', sort: 2 },
	{ id: 'square', label: 'Square', path: 'M10 10 L38 10 L38 38 L10 38 Z', viewbox: '0 0 48 48', sort: 3 },
];

describe('pickRandomShape', () => {
	it('returns a shape from the input array', () => {
		const result = pickRandomShape(sampleShapes);
		expect(sampleShapes).toContain(result.shape);
		expect(result.index).toBeGreaterThanOrEqual(0);
		expect(result.index).toBeLessThan(sampleShapes.length);
	});

	it('avoids the last index when given multiple shapes', () => {
		for (let i = 0; i < 50; i++) {
			const result = pickRandomShape(sampleShapes, 0);
			expect(result.index).not.toBe(0);
		}
	});

	it('returns shape object with correct path', () => {
		const result = pickRandomShape(sampleShapes);
		expect(result.shape.path).toBeDefined();
		expect(result.shape.path).toMatch(/^M/);
	});

	it('throws when given empty shapes array', () => {
		expect(() => pickRandomShape([])).toThrow(/No morph shapes/);
	});
});
