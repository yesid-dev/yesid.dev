/*
 * What the project, blog and service pages share while someone reads: section jumps, the active
 * contents entry, the phone contents pill, and the reading position across Back and a language switch.
 *
 * A page marks each story section with `data-reading-section={id}`, where `id` is the contents entry
 * that opens it. `locale-boot.js` reads the same marker before the app starts.
 */
import { afterNavigate } from '$app/navigation';
import { useSectionJump, type SectionJump } from '@yesid/ui/brand';
import { siteLabels } from '#lib/content/site-labels.ts';
import { getLocale } from '#lib/utils/locale-context.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import { registerDetailReadingPosition } from './locale-handoff.svelte.ts';

/** The first element the pill must not cover: a page's closing band, or the footer without one. */
const PILL_STOP = '[data-pill-aside-start], [data-testid="footer"]';

/** The pill's band from the viewport's bottom: its 20px offset, its 44px height and 8px of air. */
const PILL_CLEARANCE_PX = 72;

type PillLabels = { openAria: string; closeAria: string } | { openAria?: never; closeAria?: never };

export interface ReadingSurface {
	/** Spread on `TocNav`, beside its entries. */
	readonly contents: { heading: string; navigation: SectionJump; counter: boolean };
	/** Spread into `DetailFrame`'s `toc`, beside its entries. */
	readonly frame: { navigation: SectionJump; counter: boolean; landFragments: boolean } & PillLabels;
}

/** Call during component setup. `pill: false` leaves out the phone contents pill. */
export function createReadingSurface({ pill = true }: { pill?: boolean } = {}): ReadingSurface {
	const locale = getLocale();
	const labels = siteLabels.navChrome.shared;
	const pillLabels = {
		openAria: resolveLocale(labels.tocMobileButton, locale),
		closeAria: resolveLocale(labels.tocCloseAria, locale),
	};
	const navigation = useSectionJump(afterNavigate);
	const pillStop = pill ? trackPillStop() : undefined;
	registerDetailReadingPosition(navigation);

	return {
		contents: { heading: resolveLocale(labels.tocHeading, locale), navigation, counter: false },
		get frame() {
			// DetailFrame shows its pill only while both labels are supplied.
			const toc = { navigation, counter: false, landFragments: true };
			return pillStop && !pillStop.reached ? { ...toc, ...pillLabels } : toc;
		},
	};
}

/** Follows the stop's top edge, so the pill never covers its buttons or a focused link (WCAG 2.4.11). */
function trackPillStop(): { readonly reached: boolean } {
	let reached = $state(false);

	$effect(() => {
		const stop = document.querySelector(PILL_STOP);
		if (!stop) return;
		const update = () => {
			const box = stop.getBoundingClientRect();
			// A hidden or not-yet-laid-out marker has no visible closing band to clear.
			reached = (box.width > 0 || box.height > 0) && box.top < window.innerHeight - PILL_CLEARANCE_PX;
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
		observer.observe(stop);
		// The observer misses instant jumps past its range, so check again when scrolling ends.
		// Safari before 26.2 has no scrollend and checks on each scrolled frame.
		const scrollEvent = 'onscrollend' in window ? 'scrollend' : 'scroll';
		window.addEventListener(scrollEvent, scheduleUpdate, { passive: true });
		window.addEventListener('resize', scheduleUpdate, { passive: true });
		update();
		return () => {
			if (raf) cancelAnimationFrame(raf);
			observer.disconnect();
			window.removeEventListener(scrollEvent, scheduleUpdate);
			window.removeEventListener('resize', scheduleUpdate);
		};
	});

	return {
		get reached() {
			return reached;
		},
	};
}
