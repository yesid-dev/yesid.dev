<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { gotoPreservingScroll } from '#lib/utils/navigation-focus.ts';
	import type { Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { RailTitle } from '@yesid/ui/brand';
	import { PageSections, PageSection } from '@yesid/ui/layout';
	import StationTabs from '#lib/components/shared/StationTabs.svelte';
	import CtaBand from '#lib/components/shared/CtaBand.svelte';
	import ServiceCard from './ServiceCard.svelte';
	import { orderServices } from '#lib/utils/station.ts';
	import { isPrefersReducedMotion } from '@yesid/motion/stores/reducedMotion';

	const locale = getLocale();

	let {
		services,
		serviceSvgContents,
	}: {
		services: readonly Service[];
		serviceSvgContents: Record<string, string>;
	} = $props();

	let sorted = $derived(orderServices(services));
	const heading = resolveLocale(sitePageLabels.servicesChrome.listing.heading, locale);

	// untrack: activeId seeds from the first station once, then the IntersectionObserver and
	// station clicks own it.
	let activeId = $state(untrack(() => sorted[0]?.id ?? ''));

	// Smooth-scroll to a service card; activeId follows from the IntersectionObserver
	// once the card lands in view. Focus moves to the card's title, below the sticky strip.
	function scrollToStation(id: string, focus = false) {
		const target = document.querySelector<HTMLElement>(`#service-${id}`);
		if (!target) return;
		target.scrollIntoView({
			behavior: isPrefersReducedMotion() ? 'instant' : 'smooth',
			block: 'start',
		});
		if (focus) document.getElementById(`svc-title-${id}`)?.focus({ preventScroll: true });
	}

	// Write the shareable station parameter only on explicit station clicks; scroll-spy updates
	// must not rewrite history.
	async function handleStationSelect(id: string) {
		activeId = id;
		if (!browser) return;
		const url = new URL(page.url.href);
		url.searchParams.set('station', id);
		await gotoPreservingScroll(url.toString(), { replaceState: true });
		scrollToStation(id, true);
	}

	onMount(() => {
		if (!browser) return;

		const requested = page.url.searchParams.get('station');
		if (requested && sorted.some((s) => s.id === requested)) {
			void tick().then(() => scrollToStation(requested));
		}

		const cards = document.querySelectorAll<HTMLElement>('[id^="service-"]');
		const [firstCard] = cards;
		if (!firstCard) return;

		let observer: IntersectionObserver;
		let lastWidth = innerWidth;
		let lastHeight = innerHeight;
		const observeStations = () => {
			observer?.disconnect();
			const clearance = parseFloat(getComputedStyle(firstCard).scrollMarginTop) || 0;
			const top = Math.min(innerHeight - 1, Math.max(innerHeight * 0.3, clearance));
			observer = new IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						if (entry.isIntersecting) activeId = entry.target.id.replace('service-', '');
					}
				},
				{ rootMargin: `-${top}px 0px -${innerHeight - top - 1}px 0px` },
			);
			cards.forEach((el) => observer.observe(el));
		};
		function onResize() {
			// Ignore mobile browser chrome show/hide height changes so scroll-spy never rebuilds mid-scroll.
			if (innerWidth === lastWidth && Math.abs(innerHeight - lastHeight) <= lastHeight * 0.25) return;
			lastWidth = innerWidth;
			lastHeight = innerHeight;
			observeStations();
		}
		observeStations();
		window.addEventListener('resize', onResize, { passive: true });

		return () => {
			observer.disconnect();
			window.removeEventListener('resize', onResize);
		};
	});
</script>

<div class="services-page" data-testid="service-listing-page" data-register="reading">
	<div class="tabs-bar">
		<StationTabs services={sorted} {activeId} mode="scroll" onSelect={handleStationSelect} />
	</div>

	<PageSections divider="hand-drawn">
		<PageSection class="services-list-section" aria-labelledby="services-heading">
			<RailTitle
				clipAtHeader={false}
				{heading}
				level={1}
				titleId="services-heading"
				side="left"
				class="services-rail-title"
				size="clamp(3.5rem, 7vw, 6rem)"
				style="--rail-title-top: calc(var(--nav-clearance) + var(--strip-h) + 1.5rem)"
			>
				<ul class="service-list">
					{#each sorted as service (service.id)}
						<ServiceCard {service} svgContent={serviceSvgContents[service.id] ?? ''} showPrices />
					{/each}
				</ul>
			</RailTitle>
		</PageSection>

		<PageSection class="services-band" data-register="expressive" data-testid="services-cta">
			<CtaBand testidPrefix="services-cta-band" />
		</PageSection>
	</PageSections>
</div>

<style>
	.services-page {
		position: relative;
		overflow-x: clip;
	}

	/* Sticky under the header pill; the strip's orange runs up behind the pill. */
	.tabs-bar {
		position: sticky;
		top: var(--nav-clearance, 5.5rem);
		z-index: var(--z-rail);
	}

	:global(.services-list-section) {
		padding-block: clamp(1.5rem, 4vw, 3rem) clamp(2.5rem, 6vw, 4rem);
	}

	.service-list {
		display: flex;
		flex-direction: column;
		gap: clamp(1rem, 2vw, 1.5rem);
		max-width: 76rem;
		margin: 0 auto;
		padding: 0 var(--space-page-x);
	}

	@media (min-width: 1024px) {
		.service-list {
			padding-inline: 0;
		}
	}
</style>
