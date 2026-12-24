<!-- Scroll-driven metro intro with an in-place collapse and reversible replay. -->
<script lang="ts">
	import { onMount, onDestroy, untrack } from 'svelte';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import type { HeroData } from '#lib/live/hero-data.ts';
	import type { HeroContent, HeroAnimContent, ProjectSummary } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import MetroNetwork from '#lib/motion/svg/MetroNetwork.svelte';
	import HeroTextContent from './HeroTextContent.svelte';
	import HeroTransitCard from './HeroTransitCard.svelte';
	import { createHeroIntro } from './hero-intro.svelte.ts';
	import { createHeroReading } from './hero-reading.svelte.ts';

	const locale = getLocale();

	interface Props {
		metroSvg: string;
		hero: HeroContent;
		heroAnim: HeroAnimContent;
		initialHeroData: HeroData;
		/** Contact channels Calendar link opened by the second hero button. */
		bookingHref: string;
		/** Transit, the opening's showcase (screenshots, words and links). */
		transitProject?: ProjectSummary;
	}
	let {
		metroSvg,
		hero: heroContent,
		heroAnim: heroAnimContent,
		initialHeroData: INITIAL_HERO_DATA,
		bookingHref,
		transitProject,
	}: Props = $props();

	let pinContainer: HTMLDivElement;
	let svgWrapper: HTMLDivElement;
	let scrollPrompt: HTMLParagraphElement;
	let heroTextContainer: HTMLDivElement;

	const scrollDownLabel = $derived(resolveLocale(heroAnimContent.scrollDown, locale));
	// Fit a nowrap mono line to 90vw; budget one extra character for the cursor.
	const billboardVw = $derived.by(() => {
		const len = scrollDownLabel.length + 1;
		const size = (90 / len + 0.5) / 0.6;
		return Math.min(8, Math.max(4, size)).toFixed(2);
	});
	const heading = $derived(resolveLocale(heroContent.opening.sentence, locale));
	const lead = $derived(resolveLocale(heroContent.opening.lead, locale));
	const ctaProjectLabel = $derived(resolveLocale(heroContent.opening.ctaProject, locale));
	const bookingLabel = $derived(resolveLocale(heroContent.ctaContact, locale));
	const newTabLabel = ` ${resolveLocale(sitePageLabels.a11y.opensNewTab, locale)}`;
	const regenerateLabel = $derived(resolveLocale(heroContent.refreshButton.label, locale));
	const metroCaption = resolveLocale(sitePageLabels.ui.metroCaption, locale);

	const sceneWords = $derived({
		name: resolveLocale(heroContent.scene.name, locale),
		open: resolveLocale(heroContent.scene.open, locale),
		close: resolveLocale(heroContent.scene.close, locale),
	});

	const intro = createHeroIntro({
		elements: () => ({
			pinContainer,
			svgWrapper,
			heroTextContainer,
			scrollPrompt,
		}),
		scrollDownLabel: () => scrollDownLabel,
	});

	const reading = createHeroReading({
		initialData: untrack(() => INITIAL_HERO_DATA),
		heroContent: untrack(() => heroContent),
		locale,
	});

	const replayAriaLabel = $derived(
		intro.reducedMotion
			? intro.stillOpen
				? sceneWords.close
				: sceneWords.open
			: resolveLocale(sitePageLabels.a11y.replayIntro, locale),
	);

	onMount(() => {
		const stopIntro = intro.start();
		const stopLivePolling = reading.start();
		return () => {
			stopIntro();
			stopLivePolling();
		};
	});

	onDestroy(() => {
		reading.destroy();
		intro.destroy();
	});
</script>

<section
	class="hero-section-reserve relative {intro.collapsed ? 'hero-intro-done' : ''}"
	data-testid="hero-banner"
>
	<div
		bind:this={pinContainer}
		class="hero-pin relative flex w-full items-center justify-center overflow-hidden"
		style="padding-bottom: env(safe-area-inset-bottom, 0px);"
	>
		<div
			bind:this={svgWrapper}
			class="hero-metro-wrapper absolute inset-0 flex items-center justify-center md:px-4 md:pr-20"
		>
			{#if !intro.collapsed}
				<!-- Size the lamp against the pin viewport so track-height changes cannot rescale it. -->
				<div class="hero-lamp" aria-hidden="true"></div>
				<MetroNetwork svg={metroSvg} />
				<!-- The caption occupies the art-free bottom strip outside the centered metro frame. -->
				{#if metroCaption}
					<p class="metro-caption" data-testid="metro-caption" aria-hidden="true">
						{metroCaption}
					</p>
				{/if}
			{/if}
		</div>

		{#if !intro.collapsed}
			<svg
				class="hero-zoom-dot"
				width="100%"
				height="100%"
				aria-hidden="true"
			>
				<circle cx="0" cy="0" r="0" fill="var(--primary)" style="opacity: 0;" />
			</svg>
		{/if}

		<div
			bind:this={heroTextContainer}
			class="hero-text-layer absolute inset-0 flex items-start justify-center opacity-0"
			data-testid="hero-text-container"
		>
			<div class="w-full px-[var(--space-page-x)]">
				<div class="hero-grid">
					<HeroTextContent
						{heading}
						{lead}
						{ctaProjectLabel}
						ctaProjectHref={localizeHref('/contact', locale)}
						{bookingLabel}
						{bookingHref}
						{newTabLabel}
						replayEnabled={intro.replayEnabled}
						beaconSettled={intro.collapsed}
						{replayAriaLabel}
						replayExpanded={intro.reducedMotion ? intro.stillOpen : undefined}
						onReplay={intro.replay}
					/>

					<div class="hero-transit-slot" data-hero-stagger="4">
						<HeroTransitCard
							project={transitProject}
							heroData={reading.heroData}
							readingState={reading.readingState}
							stateLine={reading.stateLine}
							refreshing={reading.refreshing}
							announcement={reading.announcement}
							{regenerateLabel}
							onRefresh={reading.refresh}
							onRegenerate={reading.regenerate}
						/>
					</div>
				</div>
			</div>
		</div>

		<p
			bind:this={scrollPrompt}
			class="scroll-prompt pointer-events-none absolute left-0 w-full text-center font-mono font-black uppercase leading-[0.95] text-primary md:whitespace-nowrap md:leading-none"
			style="--billboard-vw: {billboardVw}vw"
		>
			<span></span>
		</p>
	</div>

	{#if intro.reducedMotion && intro.stillOpen}
		<section
			id="metro-still-scene"
			tabindex="-1"
			aria-label={sceneWords.name}
			class="metro-still-scene mx-auto w-full max-w-5xl p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
		>
			<h2 class="text-center">{sceneWords.name}</h2>
			<MetroNetwork svg={metroSvg} still />
		</section>
	{/if}
</section>

<style>
	/* Reserve the trigger height plus its pin extension (100svh + 220% mobile / 450% desktop). */
	.hero-section-reserve {
		min-height: 320svh;
	}

	@media (--desktop-min) {
		.hero-section-reserve {
			min-height: 550svh;
		}
	}

	.hero-pin {
		height: 100lvh;
	}

	.hero-zoom-dot {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		overflow: visible;
	}

	.hero-lamp {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background-image: radial-gradient(120vw 100% at 50% 0%, color-mix(in srgb, var(--glow) 12%, transparent), transparent 60%);
	}

	/* CSS disables the intro and scroll reserve under reduced motion before hydration. */
	@media (prefers-reduced-motion: reduce) {
		.hero-section-reserve {
			min-height: 100svh;
		}

		.hero-pin {
			height: auto;
			min-height: 100svh;
		}

		.hero-metro-wrapper {
			display: none;
		}

		.scroll-prompt {
			display: none;
		}

		:global(.hero-section-reserve [data-testid='hero-text-container']) {
			align-self: stretch;
			align-items: start;
			opacity: 1 !important;
			position: relative !important;
		}
	}

	/* The collapsed hero is the SSR default; replay temporarily restores the full intro track.
	   Anchor the settled layer and grid below the header while their content is being parsed. */
	.hero-section-reserve.hero-intro-done {
		min-height: 100svh;
	}

	.hero-intro-done .hero-pin {
		height: auto;
		min-height: 100svh;
	}

	.hero-intro-done .hero-metro-wrapper {
		display: none;
	}

	.hero-intro-done .scroll-prompt {
		display: none;
	}

	:global(.hero-section-reserve.hero-intro-done [data-testid='hero-text-container']) {
		align-self: stretch;
		align-items: start;
		opacity: 1 !important;
		position: relative !important;
		transform: none !important;
	}

	/* Keep the caption in the wrapper's art-free bottom strip to prevent overlap at every breakpoint. */
	.metro-caption {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		bottom: clamp(10px, 2.5vh, 28px);
		margin: 0;
		width: max-content;
		max-width: calc(100vw - 32px);
		text-align: center;
		font-family: var(--font-mono);
		font-size: 10px;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--secondary-foreground);
		opacity: 0;
		pointer-events: none;
	}

	@media (--tablet-min) {
		.metro-caption {
			font-size: var(--text-micro);
		}
	}

	.hero-text-layer {
		/* While the intro plays, the layer floats over the metro scene and lets the scroll through. */
		pointer-events: none;
		width: 100%;
		padding-top: calc(var(--nav-clearance) + 1rem);
		padding-bottom: 2rem;
	}

	.hero-text-layer :global(a),
	.hero-text-layer :global(button) {
		pointer-events: auto;
	}

	/* Settled (the default) or reduced motion: the layer is the opening itself, in the page's flow,
	   so every part of it, the Transit card included, takes the pointer and taps. */
	:global(.hero-section-reserve.hero-intro-done [data-testid='hero-text-container']) {
		pointer-events: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.hero-section-reserve [data-testid='hero-text-container']) {
			pointer-events: auto;
		}
	}

	/* Phones and tablets stack: the offer, then Transit. */
	.hero-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2rem;
		align-items: start;
	}

	.scroll-prompt {
		font-size: 11.5vw;
		letter-spacing: -0.3vw;
		bottom: calc(100lvh - 100dvh);
	}

	@media (--tablet-min) {
		.scroll-prompt {
			font-size: var(--billboard-vw, 6.8vw);
			letter-spacing: -0.5vw;
			bottom: 0;
		}
	}

	/* Desktop: the offer and Transit share the width evenly, close under the header; the opening
	   fills the window as a minimum and grows with short windows or large text. */
	@media (--desktop-min) {
		.hero-text-layer {
			padding-top: calc(var(--nav-clearance) + 0.5rem);
			padding-bottom: 2.5rem;
		}
		.hero-grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: clamp(2.5rem, 4vw, 5rem);
			/* Place the offer and Transit card from the viewport so late parsed content cannot shift them. */
			align-items: start;
		}

		/* Give the card room below the header from the viewport. The footprint floor grows with
		   the preview's width and stays independent of parsed card rows. */
		.hero-transit-slot {
			margin-block-start: max(0px, calc((100svh - max(50rem, 33.25rem + 20vw)) / 2));
		}

		/* Give the offer a viewport-relative inset without sizing it from the Transit card. */
		.hero-grid > :global(.hero-viewport-text) {
			margin-block-start: min(16svh, 9rem);
		}
	}
</style>
