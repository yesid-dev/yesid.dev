<!--
  ServiceCard: interactive service card shared by /services and the home services grid.
  Uses a single ServiceSvgPanel repositioned via CSS grid areas and an unconditional
  container query so each card mounts only one SVG/GSAP instance.
-->
<script lang="ts">
	import type { Service } from '#lib/types.ts';
	import { resolveLabels, resolveLocale } from '#lib/utils/locale.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { priceParts } from '#lib/utils/price.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { servicesGridContent } from '#lib/content/site-content.ts';
	import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { Card } from '@yesid/ui/card';
	import { Button } from '@yesid/ui/button';
	import { Separator } from '@yesid/ui/separator';
	import TitleWithDot from '#lib/components/shared/TitleWithDot.svelte';
	import ServiceSvgPanel from './ServiceSvgPanel.svelte';

	const locale = getLocale();

	export interface ServiceCardProps {
		/** The service data to display */
		service: Service;
		/** Raw SVG content for the service illustration */
		svgContent: string;
		headingLevel?: 2 | 3;
		/** Adapt the shared card to a narrower grid column (home 2-up grid). */
		responsive?: boolean;
		/** Name the service's first options with their prices, in one line. */
		showPrices?: boolean;
		class?: string;
		[key: string]: unknown;
	}

	let {
		service,
		svgContent,
		headingLevel = 2,
		responsive = false,
		showPrices = false,
		class: className = '',
		...rest
	}: ServiceCardProps = $props();

	let deepDiveLabel = $derived(resolveLocale(sitePageLabels.servicesChrome.listing.deepDiveLabel, locale));
	let href = $derived(localizeHref(`/services/${service.id}`, locale));
	let title = $derived(resolveLocale(service.title, locale));
	let description = $derived(resolveLocale(service.description, locale));
	let benefitHeadline = $derived(
		service.benefitHeadline ? resolveLocale(service.benefitHeadline, locale) : null,
	);
	let metricValue = $derived(
		service.impactMetric ? resolveLocale(service.impactMetric.value, locale) : null,
	);
	let metricLabel = $derived(
		service.impactMetric ? resolveLocale(service.impactMetric.label, locale) : null,
	);

	const { fromPrice, monthlyPrice } = sitePageLabels.servicesChrome.prices;
	const priceLabels = $derived(resolveLabels({ fromPrice, monthlyPrice }, locale));
	const PRICES_ON_CARD = 3;
	let cardPrices = $derived(
		showPrices ? (service.prices ?? []).filter((price) => !price.extra).slice(0, PRICES_ON_CARD) : [],
	);

	const drawingAttributes = $derived(
		responsive
			? {
					'aria-hidden': false,
					disabled: $prefersReducedMotion,
					tabindex: 0,
					'aria-label': resolveLocale(servicesGridContent.viewIllustrationAria, locale).replace(
						'{title}',
						title,
					),
				}
			: {},
	);

	let deepDive = $state<HTMLAnchorElement | null>(null);

	// A click anywhere on the card that is not on its link or its drawing follows "Deep dive";
	// a text selection is reading, not a click.
	function openFromCard(event: MouseEvent) {
		if (event.defaultPrevented || event.button !== 0) return;
		const target = event.target as Element | null;
		if (!target || target.closest('a, button')) return;
		if (window.getSelection()?.toString()) return;
		deepDive?.click();
	}
</script>

<li
	class="service-item {className}"
	id="service-{service.id}"
	data-testid="service-card-{service.id}"
	{...rest}
>
	<Card
		interactive
		class={responsive ? 'service-card h-full' : 'service-card'}
		onclick={openFromCard}
	>
		<div class="service-card-inner" class:has-art={Boolean(svgContent)}>
			<svelte:element
				this={`h${headingLevel}`}
				class="service-title"
				id="svc-title-{service.id}"
				tabindex="-1"
			>
				<TitleWithDot text={title} />
			</svelte:element>

			{#if svgContent}
				<div class="card-art">
					<ServiceSvgPanel {svgContent} {...drawingAttributes} />
				</div>
			{/if}

			<div class="service-body">
				{#if benefitHeadline}
					<p class="benefit-headline">{benefitHeadline}</p>
				{/if}

				<p class="service-description">{description}</p>

				{#if cardPrices.length > 0}
					<ul class="service-prices" data-testid="service-prices">
						{#each cardPrices as price (price.key)}
							{@const { before, figure, after } = priceParts(price, locale, priceLabels)}
							<li>{resolveLocale(price.label, locale)} <strong>{before.toLowerCase()}{figure}{after}</strong></li>
						{/each}
					</ul>
				{/if}

				<div class="service-foot">
					<Separator
						variant="hand-drawn"
						class="absolute inset-x-0 -top-[4px]"
						data-testid="content-divider"
					/>
					{#if metricValue}
						<p class="service-metric" data-testid="service-metric">
							<span class="metric-value">{metricValue}</span>
							{#if metricLabel}
								<span class="metric-label">{metricLabel}</span>
							{/if}
						</p>
					{/if}
					<Button
						bind:ref={deepDive}
						{href}
						size="cta"
						wrap
						class="deep-dive-cta min-h-11 max-w-full min-w-0 {responsive ? '' : 'py-3'}"
						data-testid="service-deep-dive-{service.id}"
					>
						{deepDiveLabel}<span class="sr-only">: {title}</span>
					</Button>
				</div>
			</div>
		</div>
	</Card>
</li>

<style>
	.service-item {
		container: service-card / inline-size;
		min-width: 0;
		list-style: none;
		/* A station jump lands the card below the header pill and the sticky strip. */
		scroll-margin-top: calc(var(--nav-clearance) + var(--strip-h) + 1rem);
	}

	.service-card-inner {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas:
			'title'
			'body';
		align-content: center;
		padding: 0.5rem clamp(1.25rem, 2.5vw, 2rem);
		cursor: pointer;
	}

	.service-card-inner.has-art {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'title art'
			'body  art';
		column-gap: clamp(1.5rem, 3vw, 3rem);
	}

	.service-title {
		grid-area: title;
		min-width: 0;
		overflow-wrap: anywhere;
		cursor: auto;
		font-family: var(--font-heading);
		font-size: clamp(1.5rem, 1rem + 1.5vw, 2rem);
		font-weight: 900;
		color: var(--foreground);
		line-height: 1.15;
		letter-spacing: -0.02em;
		margin: 0 0 0.75rem;
		scroll-margin-top: calc(var(--nav-clearance) + var(--strip-h) + 1rem);
	}

	.service-body {
		grid-area: body;
		overflow-wrap: anywhere;
		min-width: 0;
		cursor: auto;
	}

	.benefit-headline {
		font-size: var(--text-subheading);
		font-weight: 600;
		color: var(--foreground);
		line-height: 1.35;
		margin: 0 0 0.75rem;
	}

	.service-description {
		font-size: var(--text-body);
		line-height: 1.6;
		color: var(--secondary-foreground);
		max-width: 60ch;
		margin: 0 0 1.5rem;
	}

	/* The prices close the description, so they stay together. */
	.service-description:has(+ .service-prices) {
		margin-bottom: 0.5rem;
	}

	/* The line breaks between two prices, never inside one. */
	.service-prices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem 1.5rem;
		padding: 0;
		list-style: none;
		margin: 0 0 1.5rem;
		font-size: var(--text-body);
		font-weight: 500;
		line-height: 1.5;
		color: var(--foreground);
	}

	.service-prices strong {
		font-weight: 700;
		color: var(--primary);
	}

	.service-foot {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 1rem 2rem;
		padding-top: 1rem;
	}

	.service-metric {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.625rem;
		min-width: 0;
		margin: 0;
	}

	.metric-value {
		max-width: 100%;
		overflow-wrap: anywhere;
		font-family: var(--font-heading);
		font-size: var(--text-heading);
		font-weight: 900;
		line-height: 1.2;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}

	.metric-label {
		font-size: var(--text-small);
		color: var(--secondary-foreground);
	}

	.card-art {
		grid-area: art;
		align-self: center;
		overflow: hidden;
	}

	/* A square frame at card size, so the four cards stay compact. */
	.card-art :global(.svg-panel) {
		width: clamp(160px, 15vw, 220px);
		aspect-ratio: 1;
	}

	/* Narrow card container: drawing sits beside the title at 56px, body spans full width. */
	@container service-card (max-width: 38rem) {
		.service-card-inner.has-art {
			grid-template-areas:
				'title art'
				'body  body';
			align-items: center;
			row-gap: 0.75rem;
			column-gap: 0.75rem;
		}

		.service-title {
			margin: 0;
			overflow-wrap: break-word;
		}

		.card-art {
			--service-svg-size: 56px;
		}

		.card-art :global(.svg-panel) {
			width: auto;
			aspect-ratio: auto;
			padding: 0.5rem;
		}

		.service-description,
		.service-prices {
			margin-bottom: 1rem;
		}

		.service-foot :global(.deep-dive-cta) {
			flex: 1 1 100%;
			min-height: 44px;
		}
	}
</style>
