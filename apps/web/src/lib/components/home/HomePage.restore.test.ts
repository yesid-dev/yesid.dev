import { cleanup, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScrollContext } from '#lib/state/locale-handoff.svelte.ts';

const handoffMocks = vi.hoisted(() => ({
	registered: null as ScrollContext | null,
	instantScrollTo: vi.fn(),
}));

vi.mock('#lib/state/locale-handoff.svelte.ts', () => ({
	registerScrollContext: (ctx: ScrollContext) => {
		handoffMocks.registered = ctx;
		return () => {
			if (handoffMocks.registered === ctx) handoffMocks.registered = null;
		};
	},
	instantScrollTo: handoffMocks.instantScrollTo,
}));

vi.mock('#lib/directus/assets.ts', () => ({
	asset: (id: string, preset?: string) => `/test-assets/${id}${preset ? `?key=${preset}` : ''}`,
	assetImage: (id: string, preset?: string) => ({
		src: `/test-assets/${id}${preset ? `?key=${preset}` : ''}`,
	}),
}));

import HomePage from './HomePage.svelte';
import {
	aboutContent,
	closerContent,
	heroAnimContent,
	heroContent,
	manifestoContent,
	proofReelContent,
	servicesGridContent,
} from '#lib/content/site-content.ts';
import { catalog } from '#lib/catalog/index.ts';
import { siteMeta } from '#lib/content/site-meta.ts';
import { INITIAL_HERO_DATA } from '#lib/live/hero-data.ts';

const featuredProjects = catalog.projects
	.featured()
	.map((project) => catalog.projects.find(project.slug)!);

let originalScrollHeight: PropertyDescriptor | undefined;
let originalInnerHeight: PropertyDescriptor | undefined;
let originalScrollY: PropertyDescriptor | undefined;

afterEach(() => {
	cleanup();
	handoffMocks.registered = null;
	handoffMocks.instantScrollTo.mockClear();
	if (originalScrollHeight) Object.defineProperty(document.documentElement, 'scrollHeight', originalScrollHeight);
	else delete (document.documentElement as unknown as Record<string, unknown>).scrollHeight;
	if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight);
	if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
	else delete (window as unknown as Record<string, unknown>).scrollY;
	vi.restoreAllMocks();
});

describe('HomePage scroll restore', () => {
	it('captures and restores top, middle, and bottom fractions directly without waiting on animation frames', () => {
		originalScrollHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'scrollHeight');
		originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
		originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');

		let scrollY = 0;
		Object.defineProperty(document.documentElement, 'scrollHeight', {
			configurable: true,
			get: () => 5000,
		});
		Object.defineProperty(window, 'innerHeight', {
			configurable: true,
			get: () => 1000,
		});
		Object.defineProperty(window, 'scrollY', {
			configurable: true,
			get: () => scrollY,
		});

		const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

		render(HomePage, {
			props: {
				metroSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
				hero: heroContent,
				heroAnim: heroAnimContent,
				manifesto: manifestoContent,
				proofReel: proofReelContent,
				servicesGrid: servicesGridContent,
				about: aboutContent,
				closer: closerContent,
				initialHeroData: INITIAL_HERO_DATA,
				services: catalog.services.available(),
				featuredProjects,
				siteMeta,
				bookingHref: 'https://cal.com/fixture',
			},
		});

		expect(handoffMocks.registered).not.toBeNull();
		rafSpy.mockClear();

		for (const [label, y, expectedFraction] of [
			['top', 0, 0],
			['middle', 2000, 0.5],
			['bottom', 4000, 1],
		] as const) {
			scrollY = y;
			const snap = handoffMocks.registered!.capture() as { kind: string; fraction: number; y: number };
			expect(snap, label).toEqual({ kind: 'home-fraction', fraction: expectedFraction, y });

			handoffMocks.instantScrollTo.mockClear();
			handoffMocks.registered!.restore(snap);
			expect(handoffMocks.instantScrollTo, label).toHaveBeenCalledExactlyOnceWith(y);
		}

		expect(rafSpy).not.toHaveBeenCalled();
	});
});
