import { flushSync, onDestroy, onMount, tick, untrack } from 'svelte';
import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
import { isViewportAtMost } from '@yesid/motion/utils/device';
import {
	gsap,
	initScrollTriggerConfig,
	loadCustomEase,
	loadDrawSVG,
	ScrollTrigger,
} from '@yesid/motion/utils/gsap';
import { createHeroTimeline } from '#lib/motion/scrubs/createHeroTimeline.ts';
import { heroRewindEase } from '#lib/motion/utils/heroRewind.ts';

interface HeroIntroElements {
	readonly pinContainer: HTMLElement | undefined;
	readonly svgWrapper: HTMLElement | undefined;
	readonly heroTextContainer: HTMLElement | undefined;
	readonly scrollPrompt: HTMLElement | undefined;
}

export interface HeroIntroOptions {
	readonly elements: () => HeroIntroElements;
	readonly scrollDownLabel: () => string;
}

export interface HeroIntro {
	readonly collapsed: boolean;
	readonly replayEnabled: boolean;
	readonly reducedMotion: boolean;
	readonly stillOpen: boolean;
	/** Play the intro backwards from its end, or open and close the still scene under reduced motion. */
	replay(): Promise<void>;
}

const REWIND_STOP_KEYS = new Set([
	'PageDown',
	'PageUp',
	'ArrowDown',
	'ArrowUp',
	' ',
	'Home',
	'End',
]);

/** Call during component setup. The intro starts collapsed and stops when the component is destroyed. */
export function createHeroIntro(options: HeroIntroOptions): HeroIntro {
	let mounted = $state(false);
	let prefersReduced = $state(false);
	let collapsed = $state(true);
	let stillOpen = $state(false);
	const reducedMotion = $derived(mounted && prefersReduced);

	let cleanupTimeline: (() => void) | undefined;
	let destroyed = false;
	let replayArming = false;
	let restoreReplayFocus = false;

	let rewindFrame: number | undefined;
	let rewindTrigger: ReturnType<typeof ScrollTrigger.getAll>[number] | undefined;
	let finishRewind: (() => void) | undefined;
	let refreshProgress: number | undefined;

	function replayButton(): HTMLButtonElement | null {
		return (
			options.elements().heroTextContainer?.querySelector<HTMLButtonElement>('[data-testid="hero-dot-replay"]') ??
			null
		);
	}

	function jumpTo(top: number): void {
		window.scrollTo({ top, behavior: 'auto' });
	}

	function setRewindLayers(): void {
		const { heroTextContainer, svgWrapper } = options.elements();
		if (!heroTextContainer || !svgWrapper) return;
		// Keep 3D layer promotion and will-change off so 100x+ zoom stays vector-sharp and avoids mobile texture stalls.
		gsap.set([heroTextContainer, svgWrapper], { force3D: false });
		heroTextContainer.style.willChange = '';
		svgWrapper.style.willChange = '';
	}

	function prepareRewindRefresh(): void {
		if (!rewindTrigger?.animation) return;
		refreshProgress = rewindTrigger.animation.progress();
		// Global refresh reverts every pin, including disabled ones. Let it measure and restore ours too.
		rewindTrigger.enable(false, false);
	}

	function restoreRewindRefresh(): void {
		if (!rewindTrigger?.animation || refreshProgress === undefined) return;
		rewindTrigger.disable(false);
		rewindTrigger.animation.progress(refreshProgress);
		setRewindLayers();
		refreshProgress = undefined;
	}

	function stop(): void {
		ScrollTrigger.removeEventListener('refreshInit', prepareRewindRefresh);
		ScrollTrigger.removeEventListener('refresh', restoreRewindRefresh);
		refreshProgress = undefined;
		if (rewindFrame !== undefined) cancelAnimationFrame(rewindFrame);
		rewindFrame = undefined;
		const trigger = rewindTrigger;
		rewindTrigger = undefined;
		if (trigger?.animation && !destroyed) {
			// Match the document to the already-painted frame before handing control back to scrolling.
			const paintedProgress = trigger.animation.progress();
			const top = trigger.start + paintedProgress * (trigger.end - trigger.start);
			jumpTo(top);
			trigger.enable(false, false);
			ScrollTrigger.update();
			const scrub = trigger.getTween();
			if (scrub) scrub.pause();
			trigger.animation.progress(paintedProgress);
		}
		if (trigger) {
			const { heroTextContainer, svgWrapper } = options.elements();
			if (heroTextContainer && svgWrapper) {
				gsap.set([heroTextContainer, svgWrapper], { force3D: 'auto' });
				heroTextContainer.style.willChange = '';
				svgWrapper.style.willChange = '';
			}
		}
		const finish = finishRewind;
		finishRewind = undefined;
		finish?.();
	}

	function scrollBackToTop(): Promise<void> {
		stop();
		const { pinContainer } = options.elements();
		const trigger = ScrollTrigger.getAll().find((t) => t.trigger === pinContainer && Boolean(t.vars.pin));
		if (!trigger?.animation) {
			jumpTo(0);
			return Promise.resolve();
		}
		const animation = trigger.animation;
		// Touch scrubbing may still be catching up to the prepared end frame.
		const scrub = trigger.getTween();
		if (scrub) scrub.progress(1);
		animation.progress(1);
		rewindTrigger = trigger;
		// Keep the pin's geometry, but avoid full-page scroll/layout work for every reverse frame.
		trigger.disable(false);
		ScrollTrigger.addEventListener('refreshInit', prepareRewindRefresh);
		ScrollTrigger.addEventListener('refresh', restoreRewindRefresh);
		setRewindLayers();
		const startedAt = performance.now();
		return new Promise((resolve) => {
			finishRewind = resolve;
			const frame = () => {
				// A busy touch frame can deliver an old RAF timestamp. Use the current clock so the final handoff cannot lag behind it.
				const elapsed = Math.min(1, (performance.now() - startedAt) / 2000);
				animation.progress(1 - heroRewindEase(elapsed));
				if (elapsed < 1) rewindFrame = requestAnimationFrame(frame);
				else stop();
			};
			rewindFrame = requestAnimationFrame(frame);
		});
	}

	// Clear all intro inline styles so replay starts from the same CSS baseline as a fresh mount.
	function clearIntroSceneStyles(): void {
		const { pinContainer, svgWrapper, heroTextContainer, scrollPrompt } = options.elements();
		if (!pinContainer || !svgWrapper || !heroTextContainer || !scrollPrompt) return;
		const pieces = pinContainer.querySelectorAll(
			'.metro-line, .metro-station, .metro-bg, .metro-label, .metro-caption',
		);
		const staggers = heroTextContainer.querySelectorAll('[data-hero-stagger]');
		gsap.set(
			[svgWrapper, scrollPrompt, heroTextContainer, ...Array.from(staggers), ...Array.from(pieces)],
			{ clearProps: 'all' },
		);
		svgWrapper.style.transformOrigin = '';
		svgWrapper.style.willChange = '';
		heroTextContainer.style.transformOrigin = '';
		heroTextContainer.style.willChange = '';
		const heroDot = heroTextContainer.querySelector<SVGSVGElement>('.hero-dot');
		if (heroDot) heroDot.style.opacity = '';
		const berri = pinContainer.querySelector<SVGElement>('.metro-berri');
		if (berri) berri.style.visibility = '';
	}

	// Collapse the track synchronously and subtract its removed height before paint so the hero never flashes or shifts.
	function collapseIntroTrack(): void {
		if (destroyed || collapsed) return;
		const beforeHeight = document.documentElement.scrollHeight;
		const beforeY = window.scrollY;
		cleanupTimeline?.();
		cleanupTimeline = undefined;
		clearIntroSceneStyles();
		flushSync(() => {
			collapsed = true;
		});
		if (destroyed) return;
		const delta = Math.max(0, beforeHeight - document.documentElement.scrollHeight);
		jumpTo(Math.max(0, beforeY - delta));
		ScrollTrigger.refresh();
		if (restoreReplayFocus && document.activeElement === document.body) {
			replayButton()?.focus({ preventScroll: true });
		}
		restoreReplayFocus = false;
	}

	function setupIntroSync(): void {
		if (destroyed) return;
		const { pinContainer, svgWrapper, heroTextContainer, scrollPrompt } = options.elements();
		if (!pinContainer || !svgWrapper || !heroTextContainer || !scrollPrompt) return;

		const svg = pinContainer.querySelector('[data-testid="metro-network"]');
		if (!svg) return;

		const heroDot = heroTextContainer.querySelector<SVGSVGElement>('.hero-dot');
		if (!heroDot) return;

		initScrollTriggerConfig();

		// The scroll instruction stays still throughout the intro.
		const scrollText = scrollPrompt.querySelector('span');
		if (scrollText) scrollText.textContent = options.scrollDownLabel();

		const zoomDotOverlay = pinContainer.querySelector<SVGSVGElement>('.hero-zoom-dot') ?? undefined;
		// Choose pin length once per replay; resizing across the breakpoint does not rebuild the timeline.
		const isMobile = isViewportAtMost(1023);

		cleanupTimeline = createHeroTimeline(pinContainer, {
			svgWrapper,
			heroTextContainer,
			heroDot,
			zoomDotOverlay,
			scrollPrompt,
			pinLength: isMobile ? '220%' : '450%',
			// Collapse synchronously on the next microtask before the browser paints an intermediate frame.
			onIntroComplete: () => {
				if (replayArming) return;
				queueMicrotask(() => {
					collapseIntroTrack();
				});
			},
		});
	}

	async function toggleStillScene(): Promise<void> {
		stillOpen = !stillOpen;
		await tick();
		if (destroyed) return;
		const { pinContainer } = options.elements();
		const target = stillOpen
			? pinContainer?.parentElement?.querySelector<HTMLElement>('#metro-still-scene')
			: replayButton();
		target?.scrollIntoView({ behavior: 'instant', block: 'center' });
		target?.focus({ preventScroll: true });
	}

	// Rebuild and correct the pin end before paint, then rewind; jumping directly to the end must not arm completion.
	async function replay(): Promise<void> {
		if (destroyed || replayArming || !mounted) return;
		if (reducedMotion) {
			await toggleStillScene();
			return;
		}
		const { pinContainer, heroTextContainer } = options.elements();
		if (!pinContainer || !heroTextContainer) return;

		restoreReplayFocus = document.activeElement === replayButton();
		replayArming = true;
		try {
			if (collapsed) {
				// Preload plugins and fonts BEFORE mutating layout so no intermediate frame can paint.
				await Promise.all([loadDrawSVG(), loadCustomEase(), document.fonts?.ready ?? Promise.resolve()]);
				if (destroyed || reducedMotion) return;
				const beforeHeight = document.documentElement.scrollHeight;
				const beforeY = window.scrollY;
				// Shield the settled text across the class flip until the rebuilt timeline owns opacity.
				heroTextContainer.style.opacity = '1';
				flushSync(() => {
					collapsed = false;
				});
				if (destroyed) return;
				// Overshoot by one viewport so the first render cannot arm completion and collapse the rebuilt track.
				jumpTo(
					beforeY +
						Math.max(0, document.documentElement.scrollHeight - beforeHeight) +
						window.innerHeight,
				);
				setupIntroSync();
				if (destroyed) return;
				// Remove the shield before tween initialization so backward scrubbing restores CSS opacity instead of the shield.
				heroTextContainer.style.opacity = '';
				// Refresh materializes pin bounds and updates downstream triggers before the corrective jump.
				ScrollTrigger.refresh();

				const st = ScrollTrigger.getAll().find(
					(t) => t.trigger === pinContainer && Boolean(t.vars.pin),
				);
				if (st) {
					jumpTo(st.end + Math.max(0, beforeY - st.start));
					ScrollTrigger.update();
				}
			}
			await scrollBackToTop();
		} finally {
			replayArming = false;
		}
	}

	function onKeydownRewind(event: KeyboardEvent): void {
		if (rewindFrame !== undefined && REWIND_STOP_KEYS.has(event.key)) {
			stop();
		}
	}

	$effect(() =>
		prefersReducedMotion.subscribe((value) => {
			prefersReduced = value;
		}),
	);

	$effect(() => {
		if (!mounted) return;
		const reduce = prefersReduced;
		untrack(() => {
			if (reduce) stop();
			if (stillOpen) {
				stillOpen = false;
				replayButton()?.focus({ preventScroll: true });
			}
			if (reduce && !collapsed) queueMicrotask(collapseIntroTrack);
		});
	});

	onMount(() => {
		mounted = true;
		window.addEventListener('wheel', stop, { passive: true });
		window.addEventListener('touchstart', stop, { passive: true });
		window.addEventListener('keydown', onKeydownRewind, { passive: true });
		return () => {
			window.removeEventListener('wheel', stop);
			window.removeEventListener('touchstart', stop);
			window.removeEventListener('keydown', onKeydownRewind);
		};
	});

	onDestroy(() => {
		destroyed = true;
		stop();
		cleanupTimeline?.();
	});

	return {
		get collapsed() {
			return collapsed;
		},
		get replayEnabled() {
			return mounted;
		},
		get reducedMotion() {
			return reducedMotion;
		},
		get stillOpen() {
			return stillOpen;
		},
		replay,
	};
}
