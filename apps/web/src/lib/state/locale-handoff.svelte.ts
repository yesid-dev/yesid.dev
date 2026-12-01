/* Browser adapter for locale handoff, detail reading position, and view-transition history guard. */
import { browser } from '$app/env';
import { beforeNavigate, afterNavigate, snapshot } from '$app/navigation';
import type { SectionJump } from '@yesid/ui/brand';
import { onMount, tick } from 'svelte';
import { delocalizePath, isLocaleSwitch, pathLocale } from '#lib/utils/locale-routing.ts';
import {
	clearEarlyLocalePosition,
	createDetailReading,
	createReadingSession,
	takeEarlyLocalePosition,
	type FocusSnapshot,
	type NavigationIntent,
	type ReadingSection,
	type ScrollContext,
	type SectionBox,
	type SessionPorts,
} from './reading-session';
export type { ScrollContext } from './reading-session';

let stableIdentity: () => string | undefined = () => undefined;

/** Preserve activation before Kit repaints and resolves navigation intent. */
export function getNavigationCaptureY(): number | undefined {
	return session.departureY();
}

// Mask flag: surfaces that flash on scroll restore hold their region while true.
let restoringState = $state(false);

export const localeHandoff = {
	get restoring() {
		return restoringState;
	},
};

function normalizedIdentity(identity: string | undefined): string | undefined {
	const normalized = identity?.trim();
	return normalized || undefined;
}

/** Storage/restore scope for a page. Translated slugs share the stable identity. */
export function localeHandoffKey(pathname: string, stableIdentity?: string): string {
	const identity = normalizedIdentity(stableIdentity);
	return identity ? `id:${identity}` : delocalizePath(pathname);
}

/** Before-navigation gate, including translated routes whose slugs differ by locale. */
export function isLocaleHandoffNavigation(
	fromPathname: string,
	toPathname: string,
	stableIdentity?: string,
): boolean {
	if (pathLocale(fromPathname) === pathLocale(toPathname)) return false;
	return isLocaleSwitch(fromPathname, toPathname) || Boolean(normalizedIdentity(stableIdentity));
}

export function registerScrollContext(ctx: ScrollContext): () => void {
	return session.register(ctx);
}

function captureFocus(): FocusSnapshot | null {
	const el = document.activeElement as HTMLElement | null;
	const key = el?.dataset?.handoffFocus;
	if (!key) return null;
	const field = el as HTMLInputElement | HTMLTextAreaElement;
	const start = typeof field.selectionStart === 'number' ? field.selectionStart : null;
	const end = typeof field.selectionEnd === 'number' ? field.selectionEnd : null;
	return { key, start, end };
}

function restoreFocus(focus: FocusSnapshot | null): void {
	if (!focus) return;
	const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
		`[data-handoff-focus="${CSS.escape(focus.key)}"]`,
	);
	if (!el) return;
	el.focus();
	if (focus.start != null && typeof el.setSelectionRange === 'function') {
		try {
			el.setSelectionRange(focus.start, focus.end ?? focus.start);
		} catch {
			/* non-text input: focus alone is enough */
		}
	}
}

/** Instant scroll to `y`, shared by default restore and page-level scroll contexts. */
export function instantScrollTo(y: number): void {
	window.scrollTo(0, y);
}

function nextFrame(): Promise<void> {
	return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

const history: SessionPorts['history'] = {
	suppressAnchoring: () => {
		const root = document.documentElement;
		const previous = root.style.overflowAnchor;
		root.style.overflowAnchor = 'none';
		return () => {
			root.style.overflowAnchor = previous;
		};
	},
	pendingDiagrams: () => Boolean(document.querySelector('.mermaid-diagram[data-rendering="true"]')),
	onLayoutChange: (cb) => {
		const observer = new MutationObserver(cb);
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-rendering'],
		});
		return () => observer.disconnect();
	},
	onReaderInput: (cb) => {
		const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
		for (const event of events) window.addEventListener(event, cb, { capture: true, passive: true });
		return () => {
			for (const event of events) window.removeEventListener(event, cb, true);
		};
	},
	frame: (cb) => {
		const id = requestAnimationFrame(cb);
		return () => cancelAnimationFrame(id);
	},
};

const session = createReadingSession({
	history,
	scrollY: () => window.scrollY,
	scrollTo: instantScrollTo,
	store: {
		get: (key) => sessionStorage.getItem(key),
		set: (key, value) => sessionStorage.setItem(key, value),
		remove: (key) => sessionStorage.removeItem(key),
	},
	focus: { capture: captureFocus, restore: restoreFocus },
	afterPaint: async () => {
		await tick();
		await nextFrame();
		await nextFrame();
	},
	now: () => Date.now(),
	stableIdentity: () => stableIdentity(),
	setRestoring: (value) => {
		restoringState = value;
	},
	routing: { key: localeHandoffKey, isHandoff: isLocaleHandoffNavigation, isSwitch: isLocaleSwitch },
	initialScroll: () => takeEarlyLocalePosition(() => sessionStorage, window.location.href, Date.now()),
});

type KitIntent = {
	type: string;
	from: { url: URL } | null;
	to: { url: URL } | null;
	shallow: boolean;
	willUnload?: boolean;
	complete?: Promise<unknown>;
};
function navigationIntent(nav: KitIntent): NavigationIntent {
	return {
		type: nav.type,
		fromPath: nav.from?.url.pathname,
		toPath: nav.to?.url.pathname,
		shallow: nav.shallow,
		willUnload: nav.willUnload ?? false,
		event: 'event' in nav && nav.event instanceof Event ? nav.event : undefined,
		complete: nav.complete,
	};
}

// Register during layout initialization; navigation hooks cannot register inside onMount.
export function attachLocaleHandoff(getStableIdentity: () => string | undefined = () => undefined): void {
	if (!browser) return;
	stableIdentity = getStableIdentity;
	onMount(() => {
		const capture = (event: MouseEvent) => session.activate(event);
		window.addEventListener('click', capture, true);
		return () => {
			window.removeEventListener('click', capture, true);
			session.dispose();
		};
	});
	beforeNavigate((nav) => {
		if (!nav.willUnload) clearEarlyLocalePosition(() => sessionStorage);
		session.before(navigationIntent(nav));
	});
	afterNavigate((nav) => session.after(navigationIntent(nav)));
}

interface DetailReadingContext extends ScrollContext {
	dispose(): void;
	restoreHistory(snapshot: unknown): void | Promise<void>;
}

function sectionBox(element: HTMLElement): SectionBox {
	const box = element.getBoundingClientRect();
	const body = element.querySelector<HTMLElement>('[data-slot="collapsible-content"]');
	const bodyBox = body?.getBoundingClientRect();
	return {
		top: box.top,
		bottom: box.bottom,
		height: box.height,
		body: body && bodyBox ? { top: bodyBox.top, bottom: bodyBox.bottom, open: !body.hasAttribute('inert') } : undefined,
	};
}

function followLayout(elements: HTMLElement[], align: () => void): () => void {
	if (typeof ResizeObserver === 'undefined') return () => {};
	let active = true;
	const observer = new ResizeObserver(() => {
		if (active) align();
	});
	const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
	const dispose = () => {
		active = false;
		observer.disconnect();
		for (const event of inputs) window.removeEventListener(event, dispose, true);
	};
	observer.observe(document.body);
	for (const el of elements) observer.observe(el);
	for (const event of inputs) window.addEventListener(event, dispose, { capture: true, passive: true });
	return dispose;
}

function revealId(target: HTMLElement): string | undefined {
	const marked = target.matches('[data-toc]') ? target : target.querySelector<HTMLElement>('[data-toc]');
	return target.dataset.sectionIndex !== undefined
		? `section-${target.dataset.sectionIndex}`
		: marked?.dataset.toc || target.id;
}

/** Browser ports retain each selected element while measuring its current layout. */
export function detailReadingPosition(selector: string, navigation?: Pick<SectionJump, 'jump'>): DetailReadingContext {
	const elements = new WeakMap<ReadingSection, HTMLElement>();
	return createDetailReading({
		sections: () =>
			[...document.querySelectorAll<HTMLElement>(selector)]
				.filter((el) => {
					const box = el.getBoundingClientRect();
					return box.height > 0 && box.width > 0;
				})
				.map((el) => {
					const section: ReadingSection = {
						get box() {
							return sectionBox(el);
						},
						get revealId() {
							return revealId(el);
						},
					};
					elements.set(section, el);
					return section;
				}),
		viewportHeight: () => window.innerHeight,
		scrollY: () => window.scrollY,
		scrollTo: instantScrollTo,
		departureY: getNavigationCaptureY,
		bulkExpanded: () => document.documentElement.dataset.sectionsChoice === 'expanded',
		jump: navigation ? (id) => navigation.jump(id, { behavior: 'auto' }) : undefined,
		follow: (targets, align) => followLayout(targets.map((target) => elements.get(target)!), align),
	});
}

/** Called during initialization. Kit owns the per-history-entry snapshot lifetime. */
export function registerDetailReadingPosition(selector: string, navigation?: Pick<SectionJump, 'jump'>): void {
	const context = detailReadingPosition(selector, navigation);
	snapshot({
		id: 'detail-reading-position',
		capture: context.capture,
		restore: (saved) => {
			void context.restoreHistory(saved);
		},
	});
	onMount(() => {
		const unregister = registerScrollContext(context);
		return () => {
			unregister();
			context.dispose();
		};
	});
}

/**
 * Reloads a history traversal that lands while a view-transition navigation is
 * still pending. Runs in capture phase so SvelteKit's router does not overwrite
 * the target history entry's snapshots before the reload completes.
 */
export function guardHistoryDuringTransitions(
	target: Pick<Window, 'addEventListener' | 'removeEventListener'>,
	isPending: () => boolean,
	reload: () => void = () => location.reload(),
): () => void {
	const onPopState = (event: Event) => {
		if (!isPending()) return;
		event.stopImmediatePropagation();
		reload();
	};
	target.addEventListener('popstate', onPopState, { capture: true });
	return () => target.removeEventListener('popstate', onPopState, { capture: true });
}
