/*
 * The phone contents pill steps aside at the page's closing band (D-M2), so it never covers the
 * band's buttons or a focused link (WCAG 2.4.11). DetailFrame shows its TocPill only while both pill
 * labels are supplied, so the page drops them while `aside` is true: the kit's own option, with no
 * restyling of the pill.
 */

/** The pill's band from the viewport's bottom: its 20px offset, its 44px height and 8px of air. */
export const PILL_CLEARANCE_PX = 72;

export interface PillStepsAside {
	/** True once the closing band's top has reached the pill's line, and while it stays above it. */
	readonly aside: boolean;
}

/** Call during component setup. `selector` names the closing band, the first element the pill leaves. */
export function pillStepsAside(selector: string): PillStepsAside {
	let aside = $state(false);

	$effect(() => {
		const band = document.querySelector(selector);
		if (!band) return;
		const update = () => {
			const box = band.getBoundingClientRect();
			// A hidden or not-yet-laid-out marker has no visible closing band to clear.
			aside = (box.width > 0 || box.height > 0) && box.top < window.innerHeight - PILL_CLEARANCE_PX;
		};
		let raf = 0;
		const scheduleUpdate = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				update();
			});
		};
		const observer = new IntersectionObserver(
			update,
			{ rootMargin: `0px 0px -${PILL_CLEARANCE_PX}px 0px`, threshold: [0, 0.01] },
		);
		observer.observe(band);
		// Rely on IntersectionObserver during continuous scroll when scrollend is supported
		// (re-checking on scrollend/resize for instant jumps past the observer range); on older
		// Safari (< 26.2) without scrollend, fall back to a passive rAF-coalesced scroll listener.
		const hasScrollEnd = 'onscrollend' in window;
		if (hasScrollEnd) {
			window.addEventListener('scrollend', scheduleUpdate, { passive: true });
		} else {
			window.addEventListener('scroll', scheduleUpdate, { passive: true });
		}
		window.addEventListener('resize', scheduleUpdate, { passive: true });
		update();
		return () => {
			if (raf) cancelAnimationFrame(raf);
			observer.disconnect();
			if (hasScrollEnd) {
				window.removeEventListener('scrollend', scheduleUpdate);
			} else {
				window.removeEventListener('scroll', scheduleUpdate);
			}
			window.removeEventListener('resize', scheduleUpdate);
		};
	});

	return {
		get aside() {
			return aside;
		},
	};
}
