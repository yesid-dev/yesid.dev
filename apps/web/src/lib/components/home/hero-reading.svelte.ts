import { onDestroy, onMount } from 'svelte';
import { clock } from '@yesid/ui/state';
import { sitePageLabels } from '#lib/content/site-page-labels.ts';
import { generateHeroData, type HeroData } from '#lib/live/hero-data.ts';
import { fetchLiveKpis, startLiveKpiPolling, type LiveHeroSnapshot } from '#lib/live/live-kpis.ts';
import type { HeroContent, Locale, LocalizedString } from '#lib/types.ts';
import { fillTemplate } from '#lib/utils/labels.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import { intl } from '#lib/utils/locale-context.ts';
import type { ReadingState } from './HeroTransitCard.svelte';
import { homeLabels } from './home-labels.ts';

export interface HeroReadingOptions {
	readonly initialData: HeroData;
	readonly heroContent: HeroContent;
	readonly locale: Locale;
}

/** Call during component setup. Polling runs while the component is mounted. */
export function createHeroReading({ initialData, heroContent, locale }: HeroReadingOptions) {
	const t = sitePageLabels.transit;
	const words = (value: LocalizedString) => resolveLocale(value, locale);

	let heroData = $state<HeroData>(initialData);
	// LIVE labels require real transit data; simulated values must retain DEMO labels.
	let live = $state(false);
	let readingState = $state<ReadingState>('demo');
	let liveBase = $state<{
		freshnessS: number;
		receivedAt: number;
		citiesLive?: number;
		citiesTotal?: number;
	} | null>(null);
	let refreshFailed = $state(false);
	let refreshing = $state(false);
	let announcement = $state('');

	let liveEnabled = false;
	let destroyed = false;
	let consecutiveFailures = 0;
	let pendingLiveCheck: Promise<boolean> | null = null;
	let announceTimer: ReturnType<typeof setTimeout> | null = null;

	$effect(() => clock.subscribe());

	const ageSeconds = $derived(
		liveBase ? liveBase.freshnessS + Math.max(0, Math.round((clock.now - liveBase.receivedAt) / 1000)) : 0,
	);

	/** "22 seconds", "1 minute", "3 minutes" in the page language. */
	function ageWords(seconds: number): string {
		const s = Math.max(1, Math.round(seconds));
		if (s < 60) return s === 1 ? words(t.second) : fillTemplate(words(t.seconds), { n: String(s) });
		const m = Math.floor(s / 60);
		return m === 1 ? words(t.minute) : fillTemplate(words(t.minutes), { n: String(m) });
	}

	/** Network scope label when the API reports multi-network aggregate counts. */
	function networksWords(citiesLive?: number, citiesTotal?: number): string | null {
		if (!citiesLive || !citiesTotal || citiesTotal <= 1) return null;
		const fmt = intl.number(locale);
		if (citiesLive >= citiesTotal) {
			return fillTemplate(words(homeLabels.transit.networksAll), { n: fmt.format(citiesTotal) });
		}
		return fillTemplate(words(homeLabels.transit.networksPartial), {
			live: fmt.format(citiesLive),
			total: fmt.format(citiesTotal),
		});
	}

	/** The words beside the figures: what the reading is and how old, or why it is not live. */
	const stateLine = $derived.by((): { word?: string; text: string } => {
		const age = ageWords(ageSeconds);
		if (refreshFailed && (readingState === 'live' || readingState === 'held')) {
			return { text: fillTemplate(words(t.refreshFailedKept), { age }) };
		}
		if (refreshFailed && readingState === 'failure') return { text: words(t.refreshFailedDemo) };
		if (readingState === 'live') {
			const updated = ageSeconds < 10 ? words(t.updatedJustNow) : fillTemplate(words(t.updatedAgo), { age });
			const networks = networksWords(liveBase?.citiesLive, liveBase?.citiesTotal);
			return {
				word: words(t.stateLive),
				text: networks ? `${networks} · ${updated}` : updated,
			};
		}
		if (readingState === 'held') return { text: fillTemplate(words(t.stateHeld), { age }) };
		if (readingState === 'failure') return { text: resolveLocale(heroContent.sqlPanel.failure, locale) };
		return {
			text: `${resolveLocale(heroContent.sqlPanel.liveLabel, locale)}. ${resolveLocale(heroContent.refreshButton.helper, locale)}`,
		};
	});

	function applyLiveSnapshot(snapshot: LiveHeroSnapshot): void {
		heroData = snapshot.data;
		live = true;
		readingState = 'live';
		refreshFailed = false;
		liveBase = {
			freshnessS: snapshot.freshnessS,
			receivedAt: Date.now(),
			...(snapshot.citiesLive !== undefined && snapshot.citiesTotal !== undefined
				? { citiesLive: snapshot.citiesLive, citiesTotal: snapshot.citiesTotal }
				: {}),
		};
	}

	function dropToDemo(): void {
		live = false;
		readingState = 'failure';
		liveBase = null;
		heroData = generateHeroData();
	}

	/** One live check; resolves true when a reading arrived. */
	function refreshLive(signal?: AbortSignal): Promise<boolean> {
		// A click during a poll shares that check instead of consuming two failures.
		if (pendingLiveCheck) return pendingLiveCheck;
		pendingLiveCheck = fetchLiveKpis(fetch, signal)
			.then((snapshot) => {
				if (destroyed) return false;
				if (snapshot) {
					consecutiveFailures = 0;
					applyLiveSnapshot(snapshot);
					return true;
				}
				consecutiveFailures += 1;
				// Keep the original liveBase so a held real reading keeps ageing.
				if (live && consecutiveFailures < 2) readingState = 'held';
				else if (live) dropToDemo();
				else readingState = 'failure';
				return false;
			})
			.finally(() => {
				pendingLiveCheck = null;
			});
		return pendingLiveCheck;
	}

	/** Said politely: cleared first, so the same words are announced again. */
	function announce(text: string): void {
		if (announceTimer !== null) clearTimeout(announceTimer);
		announcement = '';
		announceTimer = setTimeout(() => {
			announceTimer = null;
			if (!destroyed) announcement = text;
		}, 80);
	}

	/** Refresh asks Transit at once; focus stays on the button, which says it is working. */
	async function refresh(): Promise<void> {
		if (refreshing || !liveEnabled) return;
		refreshing = true;
		const arrived = await refreshLive();
		if (destroyed) return;
		refreshing = false;
		refreshFailed = !arrived;
		announce(arrived ? words(t.refreshed) : stateLine.text);
	}

	function regenerate(): void {
		heroData = generateHeroData();
	}

	onMount(() => {
		// Automated browsers use deterministic demo data so E2E runs do not depend on the transit service.
		if (navigator.webdriver) return;
		liveEnabled = true;
		return startLiveKpiPolling((signal) => {
			void refreshLive(signal);
		});
	});

	onDestroy(() => {
		destroyed = true;
		if (announceTimer !== null) clearTimeout(announceTimer);
	});

	return {
		get heroData() {
			return heroData;
		},
		get readingState() {
			return readingState;
		},
		get stateLine() {
			return stateLine;
		},
		get refreshing() {
			return refreshing;
		},
		get announcement() {
			return announcement;
		},
		refresh,
		regenerate,
	};
}
