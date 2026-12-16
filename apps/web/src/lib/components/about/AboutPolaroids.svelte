<!--
  Polaroid mini-carousel — compact 1x1 card.
  Shows one polaroid at a time with left/right arrows.
  Click arrows to cycle. Tilted frame + tape effect on current.
  Stop label always top-left.
-->
<script lang="ts">
	import type { AboutPolaroid } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';

	const locale = getLocale();
	import { aboutPageContent } from '#lib/content/about-page.ts';
	import { Card } from '@yesid/ui/card';
	import AboutCardHeading from './AboutCardHeading.svelte';
	import { SliderButton } from '@yesid/ui/brand';
	import { variantImage } from '#lib/utils/variant-image.ts';
	import { persisted } from '@yesid/ui/state';

	let { polaroids, heading }: { polaroids: readonly AboutPolaroid[]; heading: string } = $props();

	// The persisted index is locale-free, so a language switch can restore it unchanged.
	const polaroid = persisted<number>('about-polaroid', 0);

	function prev() {
		polaroid.value = (polaroid.value - 1 + polaroids.length) % polaroids.length;
	}
	function next() {
		polaroid.value = (polaroid.value + 1) % polaroids.length;
	}

	// Clamp against the resolved set so a stale carried index can never read past
	// the array (defensive — the polaroid count is content-stable, but cheap).
	const currentIndex = $derived(
		polaroids.length > 0 ? ((polaroid.value % polaroids.length) + polaroids.length) % polaroids.length : 0,
	);
	const current = $derived(polaroids[currentIndex]);
	const currentMedia = $derived(current ? variantImage(current.src) : undefined);
	const alt = $derived(current ? resolveLocale(current.alt, locale) : '');
	const caption = $derived(current ? resolveLocale(current.caption, locale) : '');
	const prevPhotoAria = resolveLocale(aboutPageContent.labels.polaroidPrevAria, locale);
	const nextPhotoAria = resolveLocale(aboutPageContent.labels.polaroidNextAria, locale);
</script>

<Card class="h-full p-3" data-testid="about-polaroids">
	<div class="relative flex h-full flex-col">
		<AboutCardHeading text={heading} />
		{#if current}

		<!-- Polaroid display. Reserve the tallest polaroid frame on mobile so the
		     {#key currentIndex} remount (which briefly empties this slot) can't
		     collapse + re-expand the card on photo change. Frame = fixed img
		     (h-56 / sm:h-64) + p-1.5 pb-5 + tape. Desktop sizes from the grid row. -->
		<div class="flex flex-1 items-center justify-center min-h-[16rem] sm:min-h-[18rem] lg:[min-height:auto]">
			{#key currentIndex}
				<div
					class="relative"
					style="transform: rotate({current.rotate}deg);"
				>
					<!-- Tape -->
					<div
						class="absolute -top-1.5 left-1/2 z-10 h-4 w-8 -translate-x-1/2 bg-[rgba(255,255,255,0.15)] shadow-sm"
						style="transform: translateX(-50%) rotate({-current.rotate * 0.5}deg);"
					></div>

					<!-- Frame -->
					<div class="rounded-sm bg-white p-1.5 pb-5 shadow-lg shadow-black/40">
						<img
							src={currentMedia?.src}
							srcset={currentMedia?.srcset}
							sizes={currentMedia?.srcset
								? '(min-width: 1024px) min(16vw, 373px), (min-width: 640px) 192px, 160px'
								: undefined}
							width={currentMedia?.width}
							height={currentMedia?.height}
							{alt}
							class="h-56 w-40 bg-[var(--muted)] object-cover sm:h-64 sm:w-48 lg:h-[calc(100%-4rem)] lg:w-auto lg:max-h-[280px] lg:min-h-[160px]"
							loading="lazy"
							decoding="async"
						/>
						<p class="pointer-events-none absolute bottom-1 left-0 w-full text-center text-caption italic text-neutral-500">
							{caption}
						</p>
					</div>
				</div>
			{/key}
		</div>

		<!-- Arrow nav + counter -->
		<div class="flex items-center justify-center gap-3 pb-1">
			<SliderButton direction="previous" onclick={prev} aria-label={prevPhotoAria} data-testid="about-polaroid-prev" />
			<span class="font-mono text-caption text-[var(--muted-foreground)]" data-testid="about-polaroid-counter">{currentIndex + 1}/{polaroids.length}</span>
			<SliderButton direction="next" onclick={next} aria-label={nextPhotoAria} data-testid="about-polaroid-next" />
		</div>
		{/if}
	</div>
</Card>
