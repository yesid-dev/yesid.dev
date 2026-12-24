import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gsap } from '@yesid/motion/utils/gsap';
import { playSvgEntrance } from './svgEntrance.js';

const targets = () => [document.createElementNS('http://www.w3.org/2000/svg', 'path')];

describe('playSvgEntrance', () => {
	beforeEach(() => vi.clearAllMocks());

	it.each(['draw', 'draw-fill', 'morph'] as const)('reports completion of the whole %s entrance', (animation) => {
		const onComplete = vi.fn();

		playSvgEntrance(targets(), { animation, onComplete });

		expect(gsap.timeline).toHaveBeenCalledWith(expect.objectContaining({ onComplete }));
	});

	it('hides draw targets before drawing them', () => {
		const paths = targets();

		playSvgEntrance(paths, { animation: 'draw' });

		expect(gsap.set).toHaveBeenCalledWith(paths, { drawSVG: '0%' });
		const timeline = vi.mocked(gsap.timeline).mock.results[0]!.value as gsap.core.Timeline;
		expect(timeline.to).toHaveBeenCalledWith(
			paths,
			expect.objectContaining({ drawSVG: '100%' }),
		);
	});
});
