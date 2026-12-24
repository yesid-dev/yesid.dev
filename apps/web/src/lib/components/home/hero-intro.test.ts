import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import HeroBanner from './HeroBanner.svelte';
import { heroAnimContent, heroContent } from '#lib/content/site-content.ts';
import { INITIAL_HERO_DATA } from '#lib/live/hero-data.ts';

const METRO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
	<path fill="#1E1E1E" d="M0 0 H100 V100 H0 Z" />
	<path stroke="#E07800" fill="none" d="M10 10 L90 90" />
	<path fill="#E07800" d="M10 10 H14 V14 H10 Z" data-size="4" />
	<path fill="#E07800" d="M40 40 H60 V60 H40 Z" data-size="20" />
	<path fill="#808285" d="M5 5 H15 V15 H5 Z" />
</svg>`;

function mountHero(locale = 'en') {
	return render(HeroBanner, {
		props: {
			metroSvg: METRO_SVG,
			hero: heroContent,
			heroAnim: heroAnimContent,
			initialHeroData: INITIAL_HERO_DATA,
			bookingHref: 'https://cal.com/fixture',
		},
		context: new Map([[Symbol.for('@yesid/ui/locale'), () => locale]]),
	});
}

function createMediaQueryController(initialMatches = false) {
	let matches = initialMatches;
	const listeners = new Set<(event: MediaQueryListEvent) => void>();
	const mql = {
		get matches() {
			return matches;
		},
		media: '(prefers-reduced-motion: reduce)',
		addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
			listeners.add(listener);
		},
		removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
			listeners.delete(listener);
		},
	} as unknown as MediaQueryList;

	const originalMatchMedia = window.matchMedia;
	vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
		if (query === '(prefers-reduced-motion: reduce)') return mql;
		return originalMatchMedia.call(window, query);
	});

	return {
		set(next: boolean) {
			matches = next;
			const event = { matches: next, media: mql.media } as MediaQueryListEvent;
			listeners.forEach((listener) => listener(event));
		},
	};
}

function stubSvgGetBBox() {
	const proto =
		(typeof SVGGraphicsElement !== 'undefined' && SVGGraphicsElement.prototype) ||
		SVGElement.prototype;
	const descriptor = Object.getOwnPropertyDescriptor(proto, 'getBBox');
	Object.defineProperty(proto, 'getBBox', {
		configurable: true,
		value(this: Element) {
			const size = Number(this.getAttribute('data-size') ?? '1');
			return { x: 0, y: 0, width: size, height: size };
		},
	});
	return () => {
		if (descriptor) Object.defineProperty(proto, 'getBBox', descriptor);
		else delete (proto as unknown as Record<string, unknown>).getBBox;
	};
}

interface FakePinTrigger {
	trigger: Element;
	vars: Record<string, unknown>;
	start: number;
	end: number;
	animation: { progress: ReturnType<typeof vi.fn> };
	disable: ReturnType<typeof vi.fn>;
	enable: ReturnType<typeof vi.fn>;
	getTween: ReturnType<typeof vi.fn>;
	kill: ReturnType<typeof vi.fn>;
	onUpdate: (self: { progress: number; direction: number }) => void;
}

function wireScrollTriggerPin() {
	let activePin: FakePinTrigger | null = null;
	vi.spyOn(ScrollTrigger, 'create').mockImplementation((vars) => {
		let progressValue = 1;
		const animation = {
			progress: vi.fn((next?: number) => {
				if (typeof next === 'number') {
					progressValue = next;
					return animation;
				}
				return progressValue;
			}),
		};
		const trigger: FakePinTrigger = {
			trigger: vars.trigger as Element,
			vars: vars as unknown as Record<string, unknown>,
			start: 0,
			end: 4000,
			animation,
			disable: vi.fn(),
			enable: vi.fn(),
			getTween: vi.fn(() => null),
			kill: vi.fn(() => {
				if (activePin === trigger) activePin = null;
			}),
			onUpdate: vars.onUpdate as (self: { progress: number; direction: number }) => void,
		};
		activePin = trigger;
		return trigger as unknown as ScrollTrigger;
	});
	vi.spyOn(ScrollTrigger, 'getAll').mockImplementation(() =>
		activePin ? [activePin as unknown as ScrollTrigger] : [],
	);
	return () => activePin;
}

let restoreGetBBox: (() => void) | undefined;
let originalScrollHeight: PropertyDescriptor | undefined;
let originalScrollY: PropertyDescriptor | undefined;

beforeEach(() => {
	restoreGetBBox = stubSvgGetBBox();
	originalScrollHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'scrollHeight');
	originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
	vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
	cleanup();
	restoreGetBBox?.();
	if (originalScrollHeight) Object.defineProperty(document.documentElement, 'scrollHeight', originalScrollHeight);
	else delete (document.documentElement as unknown as Record<string, unknown>).scrollHeight;
	if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
	else delete (window as unknown as Record<string, unknown>).scrollY;
	vi.restoreAllMocks();
});

describe('HeroBanner intro lifecycle', () => {
	it('replays, collapses on intro completion, compensates scroll, refreshes triggers, and returns focus', async () => {
		createMediaQueryController(false);
		const getActivePin = wireScrollTriggerPin();
		const scrollToSpy = vi.spyOn(window, 'scrollTo');
		const refreshSpy = vi.spyOn(ScrollTrigger, 'refresh');

		let rafCallback: FrameRequestCallback | undefined;
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			rafCallback = cb;
			return 42;
		});
		vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
			rafCallback = undefined;
		});

		const view = mountHero();
		const banner = view.getByTestId('hero-banner');
		const replayBtn = view.getByTestId('hero-dot-replay');

		let scrollY = 0;
		Object.defineProperty(window, 'scrollY', {
			configurable: true,
			get: () => scrollY,
		});
		Object.defineProperty(document.documentElement, 'scrollHeight', {
			configurable: true,
			get: () => (banner.classList.contains('hero-intro-done') ? 1400 : 5000),
		});

		expect(banner).toHaveClass('hero-intro-done');
		expect(view.queryByTestId('metro-network-container')).toBeNull();

		replayBtn.focus();
		expect(document.activeElement).toBe(replayBtn);

		await fireEvent.click(replayBtn);

		// Expanded intro track mounted metro SVG and built the pinned ScrollTrigger.
		await waitFor(() => {
			expect(banner).not.toHaveClass('hero-intro-done');
			expect(getActivePin()).not.toBeNull();
		});
		expect(view.getByTestId('metro-network-container')).toBeInTheDocument();
		expect(view.container.querySelector('.scroll-prompt span')?.textContent).toBe(
			heroAnimContent.scrollDown.en,
		);
		const pin = getActivePin();
		expect(pin).not.toBeNull();
		expect(rafCallback).toBeDefined();

		// Interrupt rewind via wheel so replay settles and user takes over scrolling.
		window.dispatchEvent(new Event('wheel'));
		await tick();
		expect(pin!.enable).toHaveBeenCalled();

		// Simulate scrolling to the pin end with focus dropped to document.body.
		scrollY = 4100;
		replayBtn.blur();
		expect(document.activeElement).toBe(document.body);

		scrollToSpy.mockClear();
		refreshSpy.mockClear();

		// Drive the real createHeroTimeline onUpdate through armed completion.
		pin!.onUpdate({ progress: 0.5, direction: 1 });
		pin!.onUpdate({ progress: 1, direction: 1 });
		await tick();

		expect(banner).toHaveClass('hero-intro-done');
		expect(view.queryByTestId('metro-network-container')).toBeNull();
		// Scroll compensated by exact removed track height: 4100 - (5000 - 1400) = 500.
		expect(scrollToSpy).toHaveBeenCalledWith({ top: 500, behavior: 'auto' });
		expect(refreshSpy).toHaveBeenCalledTimes(1);
		expect(document.activeElement).toBe(replayBtn);
	});

	it('interrupts an active rewind on wheel, touchstart, and scroll keys while ignoring other keys', async () => {
		createMediaQueryController(false);
		const getActivePin = wireScrollTriggerPin();
		let nextFrameId = 100;
		let lastFrameId = 0;
		const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => {
			lastFrameId = ++nextFrameId;
			return lastFrameId;
		});

		const view = mountHero();
		const replayBtn = view.getByTestId('hero-dot-replay');

		for (const interrupt of [
			() => window.dispatchEvent(new Event('wheel')),
			() => window.dispatchEvent(new Event('touchstart')),
			() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })),
		]) {
			await fireEvent.click(replayBtn);
			await waitFor(() => {
				expect(getActivePin()).not.toBeNull();
			});
			const pin = getActivePin();
			expect(pin).not.toBeNull();
			const rewindFrameId = lastFrameId;
			cancelSpy.mockClear();
			pin!.enable.mockClear();

			// Non-scroll key leaves rewind running.
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
			expect(cancelSpy).not.toHaveBeenCalled();

			// Scroll input stops rewind and re-enables the ScrollTrigger.
			interrupt();
			await tick();
			expect(cancelSpy).toHaveBeenCalledWith(rewindFrameId);
			expect(pin!.enable).toHaveBeenCalled();
		}
	});

	it('opens and closes the still scene under reduced motion and collapses if reduced motion turns on mid-replay', async () => {
		const media = createMediaQueryController(true);
		const createSpy = vi.spyOn(ScrollTrigger, 'create');

		const view = mountHero();
		const replayBtn = view.getByTestId('hero-dot-replay');
		await tick();

		expect(replayBtn).toHaveAttribute('aria-expanded', 'false');
		await fireEvent.click(replayBtn);
		await tick();

		const stillScene = view.container.querySelector('#metro-still-scene');
		expect(stillScene).toBeInTheDocument();
		expect(document.activeElement).toBe(stillScene);
		expect(replayBtn).toHaveAttribute('aria-expanded', 'true');
		expect(createSpy).not.toHaveBeenCalled();

		await fireEvent.click(replayBtn);
		await tick();
		expect(view.container.querySelector('#metro-still-scene')).toBeNull();
		expect(document.activeElement).toBe(replayBtn);

		// Turn reduced motion off, start a replay, then enable reduced motion mid-replay.
		media.set(false);
		await tick();
		wireScrollTriggerPin();
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 11);
		vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

		await fireEvent.click(replayBtn);
		await waitFor(() => {
			expect(view.getByTestId('hero-banner')).not.toHaveClass('hero-intro-done');
		});

		media.set(true);
		await waitFor(() => {
			expect(view.getByTestId('hero-banner')).toHaveClass('hero-intro-done');
		});
	});
});
