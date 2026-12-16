<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import AnimationPause from '#lib/components/brand/AnimationPause.svelte';
	import { animationPaused } from '#lib/state/animation-pause.ts';
	import type { AboutWeatherConfig } from '#lib/types.ts';
	import type { WeatherData } from '#lib/utils/weather-refresh.ts';
	import { fetchFreshWeather } from '#lib/utils/weather-refresh.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { Card } from '@yesid/ui/card';
	import WeatherScene from './WeatherScene.svelte';
	import { nextRotation, placeAt, type WeatherPlaceId } from './weather-scene';
	import { sceneState } from './weather/scene-state';
	import { SUNSET_ALTITUDE, nextSunEvent, sunAt } from './weather/sky';
	import AboutCardHeading from './AboutCardHeading.svelte';

	let {
		config,
		weather,
		heading,
	}: {
		config: AboutWeatherConfig;
		weather?: WeatherData | null;
		heading: string;
	} = $props();

	const locale = getLocale();

	let freshWeather = $state<WeatherData | null>(null);
	const currentWeather = $derived(freshWeather ?? weather ?? null);

	// Prerendered pages cannot know the hour. The head boot (weather-daypart-boot.js)
	// stamps the card's data-theme from Montréal's sun before the first paint; the
	// drawing stays hidden until mount, when the browser sets the real sky.
	// Match the stamped daypart during browser hydration so Svelte never removes
	// data-theme (flashing back to the site theme and starting border/color transitions).
	const initialTheme =
		typeof document !== 'undefined'
			? sunAt(Date.now()).altitude < SUNSET_ALTITUDE
				? 'dark'
				: 'light'
			: undefined;
	let now = $state<number | null>(null);
	let place = $state<WeatherPlaceId>('skyline');
	let hidden = $state(false);
	let inView = $state(true);
	let cardBodyEl = $state<HTMLElement | null>(null);

	onMount(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let sunTimer: ReturnType<typeof setTimeout> | undefined;

		const clearTimers = () => {
			clearTimeout(timer);
			clearTimeout(sunTimer);
			timer = undefined;
			sunTimer = undefined;
		};

		const isActive = () => !hidden && inView;

		// Clock-aligned rotation: every visitor sees the same place in the same minute.
		// Pause holds the place (WCAG 2.2.2); play jumps to the current one.
		const update = (paused = get(animationPaused)) => {
			now = Date.now();
			if (!paused) place = placeAt(now);
		};
		const arm = () => {
			if (!isActive()) return;
			clearTimeout(timer);
			timer = setTimeout(() => {
				update();
				arm();
			}, nextRotation(Date.now()));
		};
		// Day and night switch exactly at Montréal's sunrise and sunset.
		const armSun = () => {
			if (!isActive()) return;
			clearTimeout(sunTimer);
			const at = Date.now();
			sunTimer = setTimeout(() => {
				now = Date.now();
				armSun();
			}, nextSunEvent(at) - at + 250);
		};
		const syncTimers = () => {
			if (!isActive()) {
				clearTimers();
				return;
			}
			update();
			arm();
			armSun();
		};

		let viewObserver: IntersectionObserver | undefined;
		if (typeof IntersectionObserver !== 'undefined' && cardBodyEl) {
			const rect = cardBodyEl.getBoundingClientRect();
			if (rect.width > 0 || rect.height > 0) {
				inView = rect.top < window.innerHeight + 100 && rect.bottom > -100;
			}
			viewObserver = new IntersectionObserver(
				(entries) => {
					const nextInView = entries.some((entry) => entry.isIntersecting);
					if (nextInView !== inView) {
						inView = nextInView;
						syncTimers();
					}
				},
				{ rootMargin: '100px' },
			);
			viewObserver.observe(cardBodyEl);
		}

		const unsubscribe = animationPaused.subscribe((paused) => {
			if (!paused && isActive()) update(false);
		});
		const onVisible = () => {
			hidden = document.visibilityState !== 'visible';
			syncTimers();
		};

		hidden = document.visibilityState !== 'visible';
		update();
		if (isActive()) {
			arm();
			armSun();
		}
		document.addEventListener('visibilitychange', onVisible);

		void fetchFreshWeather(locale).then((w) => {
			if (w) freshWeather = w;
		});

		return () => {
			viewObserver?.disconnect();
			clearTimers();
			unsubscribe();
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	const city = $derived(resolveLocale(config.city, locale));
	// Every visual parameter from the live data and the real sky over Montréal.
	// Before the browser knows the hour the server draws a neutral day frame, hidden.
	const scene = $derived(sceneState(currentWeather, now ?? Date.UTC(2026, 5, 21, 16)));
	const known = $derived(now !== null);
	// The card's own words from Directus; never the API's text, never English in FR/ES.
	const condition = $derived(scene.wordKey ? (config.conditions[scene.wordKey]?.[locale] ?? '') : '');
	const temperature = $derived(
		currentWeather
			? new Intl.NumberFormat(locale, { style: 'unit', unit: 'celsius' }).format(currentWeather.temp)
			: '',
	);
</script>

<!-- The card's light follows Montréal's sun (sunrise to sunset), not the site theme. -->
<Card
	class="weather-card relative h-full p-3 {known ? (scene.dark ? 'theme-dark' : 'theme-light') : initialTheme ? `theme-${initialTheme}` : ''}"
	data-testid="about-weather"
	data-daypart={known ? (scene.dark ? 'night' : 'day') : undefined}
	data-theme={known ? (scene.dark ? 'dark' : 'light') : initialTheme}
	data-phase={known ? scene.phase : undefined}
	data-register="expressive"
>
	<WeatherScene {scene} {place} pending={!known} reduced={$prefersReducedMotion} hidden={hidden || !inView} />

	<div class="relative flex h-full flex-col" bind:this={cardBodyEl}>
		<AboutCardHeading text={heading} />

		<!-- Centred as before, nudged up so the landmark below keeps its skyline. -->
		<div class="weather-text flex flex-1 flex-col items-center justify-center pb-10 text-center">
			<div class="weather-city text-lg font-semibold text-[var(--foreground)]">{city}</div>
			{#if currentWeather}
				<div class="weather-temperature mt-1 text-2xl font-bold tabular-nums text-[var(--foreground)]">
					{temperature}
				</div>
				{#if condition}
					<div class="weather-condition mt-0.5 text-sm">{condition}</div>
				{/if}
			{:else}
				<div class="mt-1 h-8" aria-hidden="true"></div>
				<div class="mt-0.5 h-5" aria-hidden="true"></div>
			{/if}
		</div>

		<AnimationPause />
	</div>
</Card>

<style>
	/* Re-declare derived tokens on the card so they follow the card's own .theme-light or .theme-dark. */
	:global(.weather-card) {
		--surface-1: var(--card);
		--surface-2: var(--card);
		--surface-3: var(--muted);
		--border-hairline: color-mix(in srgb, var(--foreground) 8%, transparent);
		container-type: inline-size;
		transition:
			background-color 0.6s ease,
			color 0.6s ease;
	}
	/* Before mount, weather-daypart-boot stamps data-theme onto the prerendered card;
	   apply that initial daypart immediately without starting card/button transitions. */
	:global(.card-surface.weather-card:not([data-daypart])),
	:global(.weather-card:not([data-daypart]) [data-slot='button']) {
		transition: none;
	}
	:global(.weather-card:is(.theme-dark, [data-theme='dark'])) {
		--border-brand: color-mix(in srgb, var(--primary) 45%, transparent);
	}
	/* The words sit on the scene itself; a soft halo in the card's colour keeps
	   them legible over any landmark without a panel. */
	.weather-text {
		text-shadow:
			0 0 2px var(--card),
			0 0 10px var(--card),
			0 0 18px color-mix(in srgb, var(--card) 70%, transparent);
	}
	/* Reading ink at 92%: secondary grey alone drops under 4.5:1 over the scene. */
	.weather-condition {
		color: color-mix(in srgb, var(--foreground) 92%, transparent);
	}
	/* The pause icon keeps 3:1 over any scene through a thin halo, no tile. */
	:global(.weather-card .animation-control svg) {
		filter: drop-shadow(0 0 1.5px var(--card)) drop-shadow(0 0 4px var(--card));
	}
	@media (max-width: 639px) {
		:global(.weather-card) {
			min-height: 176px;
		}
	}
	@container (max-width: 260px) {
		.weather-text {
			padding-bottom: 3rem;
		}
		.weather-temperature {
			font-size: 22px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.weather-card) {
			transition: none;
		}
	}
	@media (forced-colors: active) {
		.weather-text {
			text-shadow: none;
		}
	}
</style>
