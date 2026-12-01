import { tick } from 'svelte';
import { browser } from '$app/env';
import { page } from '$app/state';
import { gotoPreservingScroll } from '#lib/utils/navigation-focus.ts';
import {
	animateFlipTransition,
	captureFlipState,
	type FlipState,
} from '#lib/motion/utils/flip.ts';

export interface ListingFilterOptions<P extends string> {
	readonly params: readonly P[];
	readonly batchSelector: string;
	readonly getResults: () => readonly unknown[];
	readonly onClearLocal?: () => void;
}

export function createListingFilters<P extends string>(options: ListingFilterOptions<P>) {
	let flipState: FlipState = null;
	let searchRef = $state<HTMLInputElement | null>(null);

	$effect(() => {
		options.getResults();
		animateFlipTransition(options.batchSelector, flipState, () => {
			flipState = null;
		});
	});

	function param(key: P): string | null {
		return browser ? page.url.searchParams.get(key) : null;
	}

	async function setParam(key: P, value: string | null): Promise<void> {
		flipState = captureFlipState();
		const url = new URL(page.url.href);
		if (value) {
			url.searchParams.set(key, value);
		} else {
			url.searchParams.delete(key);
		}
		await gotoPreservingScroll(url.toString(), { replaceState: true });
	}

	async function clearAll(): Promise<void> {
		flipState = captureFlipState();
		options.onClearLocal?.();
		const url = new URL(page.url.href);
		for (const key of options.params) {
			url.searchParams.delete(key);
		}
		await gotoPreservingScroll(url.toString(), { replaceState: true });
		await tick();
		searchRef?.focus();
	}

	return {
		param,
		setParam,
		clearAll,
		get searchRef() {
			return searchRef;
		},
		set searchRef(el: HTMLInputElement | null) {
			searchRef = el;
		},
	};
}
