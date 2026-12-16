import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createCrescendoScrub } from './createCrescendoScrub.js';
import { isPrefersReducedMotion } from '@yesid/motion/stores/reducedMotion';

// Mock the reduced-motion helper so tests can flip the branch deterministically.
vi.mock('@yesid/motion/stores/reducedMotion', async (importOriginal) => {
	const mod = (await importOriginal()) as typeof import('@yesid/motion/stores/reducedMotion');
	return {
		...mod,
		isPrefersReducedMotion: vi.fn(() => false),
	};
});

describe('motion/scrubs/createCrescendoScrub', () => {
	let target: HTMLElement;
	let section: HTMLElement;

	beforeEach(() => {
		vi.clearAllMocks();
		(isPrefersReducedMotion as ReturnType<typeof vi.fn>).mockReturnValue(false);

		target = document.createElement('div');
		section = document.createElement('section');
		document.body.append(section, target);
	});

	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('returns a destroy function that cleans up inline scale', () => {
		const destroy = createCrescendoScrub(target, { section });
		expect(typeof destroy).toBe('function');
		destroy();
		expect(target.style.scale).toBe('');
	});

	it('scales target between minScale at edges and maxScale at mid-scroll in fallback mode', () => {
		const originalIO = globalThis.IntersectionObserver;
		let ioCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined;
		const rafQueue: FrameRequestCallback[] = [];
		const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			rafQueue.push(cb);
			return rafQueue.length;
		});
		(globalThis as unknown as { IntersectionObserver?: unknown }).IntersectionObserver = class {
			constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
				ioCallback = cb;
			}
			observe() {}
			disconnect() {}
		};

		try {
			vi.spyOn(section, 'getBoundingClientRect').mockReturnValue(
				new DOMRect(0, window.innerHeight, 1000, 600),
			);
			const destroy = createCrescendoScrub(target, { section, minScale: 0.85, maxScale: 1.0 });
			expect(Number(target.style.scale)).toBeCloseTo(0.85, 2);

			ioCallback?.([{ isIntersecting: true }]);
			vi.spyOn(section, 'getBoundingClientRect').mockReturnValue(
				new DOMRect(0, (window.innerHeight - 600) / 2, 1000, 600),
			);
			window.dispatchEvent(new Event('scroll'));
			while (rafQueue.length > 0) rafQueue.shift()!(16);
			expect(Number(target.style.scale)).toBeCloseTo(1.0, 2);

			destroy();
			expect(target.style.scale).toBe('');
		} finally {
			rafSpy.mockRestore();
			(globalThis as unknown as { IntersectionObserver?: unknown }).IntersectionObserver = originalIO;
		}
	});

	it('uses native ViewTimeline with sine-sampled keyframes when supported', () => {
		const originalVT = (globalThis as unknown as { ViewTimeline?: unknown }).ViewTimeline;
		const cancel = vi.fn();
		const animateSpy = vi.fn(() => ({ cancel }) as unknown as Animation);
		target.animate = animateSpy;
		const createdOptions: unknown[] = [];
		(globalThis as unknown as { ViewTimeline?: unknown }).ViewTimeline = class {
			constructor(opts: unknown) {
				createdOptions.push(opts);
			}
		};

		try {
			const destroy = createCrescendoScrub(target, { section, minScale: 0.6, maxScale: 1.4 });
			expect(createdOptions).toEqual([{ subject: section, axis: 'block' }]);
			expect(animateSpy).toHaveBeenCalledTimes(1);
			const [keyframes] = animateSpy.mock.calls[0] as unknown as [Array<{ scale: string; offset: number }>];
			expect(Number(keyframes[0]!.scale)).toBeCloseTo(0.6, 3);
			expect(Number(keyframes[Math.floor(keyframes.length / 2)]!.scale)).toBeCloseTo(1.4, 3);
			expect(Number(keyframes.at(-1)!.scale)).toBeCloseTo(0.6, 3);

			destroy();
			expect(cancel).toHaveBeenCalledTimes(1);
			expect(target.style.scale).toBe('');
		} finally {
			(globalThis as unknown as { ViewTimeline?: unknown }).ViewTimeline = originalVT;
		}
	});

	it('reduced-motion: sets target to maxScale immediately without listeners', () => {
		(isPrefersReducedMotion as ReturnType<typeof vi.fn>).mockReturnValue(true);
		const addSpy = vi.spyOn(window, 'addEventListener');

		const destroy = createCrescendoScrub(target, { section, maxScale: 1.4 });

		expect(addSpy).not.toHaveBeenCalled();
		expect(target.style.scale).toBe('1.4');
		destroy();
	});

	it('accepts custom minScale and maxScale without throwing', () => {
		const destroy = createCrescendoScrub(target, {
			section,
			minScale: 0.5,
			maxScale: 1.5,
		});
		expect(() => destroy()).not.toThrow();
	});
});
