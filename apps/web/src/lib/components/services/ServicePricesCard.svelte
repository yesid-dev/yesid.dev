<!--
  ServicePricesCard: the first card of the service rail; below desktop it follows "Is this you?".
  Each option is one row with its price; opening a row shows what the client gets in short points,
  what is not included, and what the client pays other companies.
-->
<script lang="ts">
	import Tag from '@lucide/svelte/icons/tag';
	import type { Locale, ServicePrice } from '#lib/types.ts';
	import { siteLabels } from '#lib/content/site-labels.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { resolveLabels, resolveLocale } from '#lib/utils/locale.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { linkParts, priceParts, pricePoints } from '#lib/utils/price.ts';
	import { ChevronToggle, CollapsibleSection } from '@yesid/ui/brand';
	import RailCardLink from './RailCardLink.svelte';

	let { prices, locale }: { prices: readonly ServicePrice[]; locale: Locale } = $props();

	const { paidToOthersLabel, ...words } = siteLabels.servicesChrome.prices;
	const labels = $derived(resolveLabels(words, locale));
	const newTab = $derived(` ${resolveLocale(sitePageLabels.a11y.opensNewTab, locale)}`);
	const options = $derived(prices.filter((price) => !price.extra));
	const extras = $derived(prices.filter((price) => price.extra));
</script>

{#snippet row(price: ServicePrice)}
	{@const { before, figure, after } = priceParts(price, locale, labels)}
	<li>
		<!-- A single price starts open. Otherwise `open` is never set, so a row opened while the page loads stays open. -->
		<details class="price-item" {...prices.length === 1 ? { open: true } : {}} data-testid="price-{price.key}">
			<summary class="price-row">
				<ChevronToggle open={false} size="sm" class="text-primary" />
				<span class="price-name">{resolveLocale(price.label, locale)}</span>
				<span class="price-amount">
					{#if before}<span class="price-words">{before}</span>{/if}{figure}{#if after}<span class="price-words"
							>{after}</span
						>{/if}
				</span>
			</summary>
			<div class="price-body">
				<ul class="price-points">
					{#each pricePoints(resolveLocale(price.details, locale)) as point}
						<li>
							<span class="price-dot first-line-bullet" aria-hidden="true"></span>
							<span>{point}</span>
						</li>
					{/each}
				</ul>
				{#if price.notIncluded}
					<p><strong>{labels.notIncludedLabel}</strong> {resolveLocale(price.notIncluded, locale)}</p>
				{/if}
				{#if price.paidToOthers && paidToOthersLabel}
					<p>
						<strong>{resolveLocale(paidToOthersLabel, locale)}</strong>
						{#each linkParts(resolveLocale(price.paidToOthers, locale)) as { text, href }}{#if href}<a {href} target="_blank" rel="noopener">{text}<span class="sr-only">{newTab}</span></a>{:else}{text}{/if}{/each}
					</p>
				{/if}
			</div>
		</details>
	</li>
{/snippet}

<CollapsibleSection title={labels.heading} open={true}>
	{#snippet icon()}
		<Tag class="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
	{/snippet}
	<div class="prices">
		{#if options.length > 0}
			<ul class="price-rows">
				{#each options as price (price.key)}
					{@render row(price)}
				{/each}
			</ul>
		{/if}

		{#if extras.length > 0}
			<div class="extras">
				<h3 class="extras-heading">{labels.extrasHeading}</h3>
				<ul class="price-rows">
					{#each extras as price (price.key)}
						{@render row(price)}
					{/each}
				</ul>
			</div>
		{/if}

		<div class="prices-note">
			<p>{labels.note}</p>
			<p>{labels.intro}</p>
		</div>
	</div>
	<RailCardLink href={localizeHref('/contact', locale)} label={labels.contactLink} />
</CollapsibleSection>

<style>
	.prices {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		font-size: var(--text-body);
		line-height: 1.5;
		color: var(--secondary-foreground);
	}

	.prices :is(p, h3, ul) {
		margin: 0;
	}

	.price-rows {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		padding: 0;
		list-style: none;
	}

	/* One quiet surface holds the row and its details, so an open price stays one piece. */
	.price-item {
		background: color-mix(in srgb, var(--primary) 5%, transparent);
		border: 1px solid color-mix(in srgb, var(--primary) 22%, transparent);
		border-radius: var(--radius-md);
		transition: border-color var(--duration-fast) var(--ease-default);
	}

	/* The pointer firms up the frame, as in the terminals; nothing inside it moves or fills. */
	@media (hover: hover) {
		.price-item:has(> .price-row:hover) {
			border-color: var(--border-brand-active);
		}
	}

	/* The rows match the type of the related-project links below them. */
	.price-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: var(--size-tap-min);
		padding: 0.5rem 0.625rem;
		font-size: var(--text-body);
		font-weight: 500;
		line-height: 1.5;
		color: var(--foreground);
		list-style: none;
		cursor: pointer;
		border-radius: inherit;
	}

	/* The arrow follows the native open state, so it is right before the page's script loads too. */
	details[open] > .price-row :global([data-slot='chevron-toggle']) {
		transform: rotate(90deg);
	}

	.price-row::-webkit-details-marker {
		display: none;
	}

	.price-name {
		flex: 1;
		min-width: 0;
		overflow-wrap: break-word;
	}

	.price-amount {
		flex: none;
		font-family: var(--font-heading);
		font-weight: 700;
		line-height: 1.25;
		text-align: end;
		color: var(--primary);
	}

	/* "From" and "a month" stack around the figure, so every figure keeps the same right edge. */
	.price-words {
		display: block;
		font-size: var(--text-caption);
		font-weight: 500;
		line-height: 1.3;
		color: var(--secondary-foreground);
	}

	/* The details start under the row's name: the bullets take the chevron's column. */
	.price-body {
		--chevron-size: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
		padding: 0.25rem 0.625rem 0.75rem;
	}

	.price-body > p {
		padding-inline-start: calc(var(--chevron-size) + 0.5rem);
	}

	.price-points {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0;
		list-style: none;
	}

	.price-points li {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}

	.price-dot {
		--bullet-size: 5px;
		margin-inline: calc((var(--chevron-size) - var(--bullet-size)) / 2);
		background: var(--primary);
	}

	.price-body strong {
		color: var(--foreground);
	}

	.extras {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	/* Stronger than the story's own h3, which this card sits next to below desktop. */
	.prices .extras .extras-heading {
		font-family: var(--font-mono);
		font-size: var(--text-caption);
		font-weight: 500;
		color: var(--secondary-foreground);
	}

	/* Fine print: quieter than the prices, on the same left edge as the heading and the closing link. */
	.prices-note {
		--reading-prose-size: var(--text-small);
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding-bottom: 1rem;
	}
</style>
