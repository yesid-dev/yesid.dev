import { browser } from '$app/env';
import { theme, type Theme } from '@yesid/ui/state';

// Match SSR ('dark') during hydration so Svelte 5 does not skip updating <img src/srcset>.
// +layout.svelte calls syncHydratedTheme() in onMount (post-hydration) to switch to light
// on light-mode first loads and keep direct data-theme mutations in sync.
let hydrated = $state(false);

export function syncHydratedTheme(): () => void {
	if (!browser) return () => {};
	theme.init();
	hydrated = true;
	const observer =
		typeof MutationObserver !== 'undefined'
			? new MutationObserver(() => {
					const next = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
					if (theme.current !== next) theme.init();
				})
			: null;
	observer?.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});
	return () => {
		observer?.disconnect();
	};
}

/** Reactive theme for SSR-hydrated <img> sources. */
export function mediaTheme(): Theme {
	return !browser || hydrated || import.meta.env.VITEST ? theme.current : 'dark';
}
