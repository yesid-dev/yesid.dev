// Crescendo scroll-scrub factory.
//
// Scales a target element with scroll position through its section:
// minScale at section edges, maxScale mid-scroll. Pure transform with no DOM
// reorder, no tag change, no opacity. Uses native CSS ViewTimeline on the GPU
// compositor where supported, with a lightweight IO-gated rAF fallback (zero GSAP).
//
// Reduced-motion: target is set to maxScale immediately; destroy is a no-op.

import { isPrefersReducedMotion } from '@yesid/motion/stores/reducedMotion';

export interface CrescendoOpts {
	/** Scroll-trigger ancestor, usually the containing <section>. */
	section: HTMLElement;
	/** Scale applied at the section edges (start and end of scroll). Default: 0.6 */
	minScale?: number;
	/** Scale applied mid-scroll. Default: 1.4 */
	maxScale?: number;
}

type ViewTimelineCtor = new (options: { subject: Element; axis?: 'block' | 'inline' }) => AnimationTimeline;

/**
 * Create a scroll-driven scale scrub on `target`, triggered by scroll position
 * through `opts.section`.
 */
export function createCrescendoScrub(
	target: HTMLElement,
	opts: CrescendoOpts,
): () => void {
	const { section, minScale = 0.6, maxScale = 1.4 } = opts;

	// Individual scale preserves sticky positioning and rotation; reduced motion renders the final state.
	if (isPrefersReducedMotion()) {
		target.style.scale = String(maxScale);
		return () => {};
	}

	// Primary adapter: native compositor ViewTimeline (runs 100% off main thread on Chromium/Safari).
	const ViewTimelineClass = (globalThis as unknown as { ViewTimeline?: ViewTimelineCtor }).ViewTimeline;
	if (typeof ViewTimelineClass === 'function' && typeof target.animate === 'function') {
		try {
			const timeline = new ViewTimelineClass({ subject: section, axis: 'block' });
			// Sample sin(pi * offset) at 8 stops so the compositor curve matches the rAF fallback.
			const keyframes: Keyframe[] = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((offset) => ({
				scale: (minScale + Math.sin(offset * Math.PI) * (maxScale - minScale)).toFixed(4),
				offset,
			}));
			const animation = target.animate(
				keyframes,
				{
					timeline,
					fill: 'both',
				} as KeyframeAnimationOptions,
			);
			return () => {
				animation.cancel();
				target.style.scale = '';
			};
		} catch {
			// Fall back to IO-gated rAF below if the browser rejects ViewTimeline options.
		}
	}

	// Fallback adapter: IO-gated rAF scroll progress with zero GSAP/ScrollTrigger overhead.
	let active = typeof IntersectionObserver === 'undefined';
	let raf = 0;
	let lastScale = '';

	const update = () => {
		const vh = window.innerHeight || document.documentElement.clientHeight;
		if (vh <= 0) return;
		const rect = section.getBoundingClientRect();
		const total = vh + rect.height;
		const progress = total > 0 ? Math.min(1, Math.max(0, (vh - rect.top) / total)) : 0.5;
		const t = Math.sin(progress * Math.PI);
		const scale = (minScale + t * (maxScale - minScale)).toFixed(4);
		if (scale !== lastScale) {
			lastScale = scale;
			target.style.scale = scale;
		}
	};

	const schedule = () => {
		if (!active || raf) return;
		raf = requestAnimationFrame(() => {
			raf = 0;
			update();
		});
	};

	let observer: IntersectionObserver | undefined;
	if (typeof IntersectionObserver !== 'undefined') {
		observer = new IntersectionObserver(
			(entries) => {
				active = entries.some((entry) => entry.isIntersecting);
				if (active) update();
			},
			{ rootMargin: '15% 0px 15% 0px' },
		);
		observer.observe(section);
	}

	update();
	window.addEventListener('scroll', schedule, { passive: true });
	window.addEventListener('resize', schedule, { passive: true });

	return () => {
		if (raf) cancelAnimationFrame(raf);
		observer?.disconnect();
		window.removeEventListener('scroll', schedule);
		window.removeEventListener('resize', schedule);
		target.style.scale = '';
	};
}
