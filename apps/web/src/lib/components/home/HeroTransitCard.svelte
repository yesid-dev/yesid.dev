<!--
  Transit showcase card in the home opening: displays live or demo figures, reading status,
  and refresh actions. HeroBanner owns polling and request state.
-->
<script lang="ts" module>
	export type ReadingState = 'demo' | 'live' | 'held' | 'failure';
</script>

<script lang="ts">
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { Separator } from '@yesid/ui/separator';
	import { Button } from '@yesid/ui/button';
	import type { HeroData, HeroMetric } from '#lib/live/hero-data.ts';
	import type { ProjectSummary } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale, intl } from '#lib/utils/locale-context.ts';
	import { fillTemplate } from '#lib/utils/labels.ts';
	import ProjectHeroPreview from '#lib/components/projects/ProjectHeroPreview.svelte';
	import ProjectCardShell from '#lib/components/projects/ProjectCardShell.svelte';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { homeLabels } from './home-labels.ts';

	let {
		project,
		heroData,
		readingState,
		stateLine,
		refreshing = false,
		announcement = '',
		regenerateLabel,
		onRefresh,
		onRegenerate,
	}: {
		project?: ProjectSummary;
		heroData: HeroData;
		readingState: ReadingState;
		/** The words beside the figures: what the reading is and how old, or why it is not live. */
		stateLine: { word?: string; text: string };
		refreshing?: boolean;
		/** Said politely once a refresh ends. */
		announcement?: string;
		regenerateLabel: string;
		onRefresh: () => void;
		onRegenerate: () => void;
	} = $props();

	const locale = getLocale();
	const t = sitePageLabels.transit;
	const dashboard = sitePageLabels.heroDashboard;
	const cardLine = $derived(
		project?.cardLine
			? resolveLocale(project.cardLine, locale)
			: project?.slug === 'transit-data-pipeline'
				? resolveLocale(homeLabels.transit.line, locale)
				: '',
	);
	const titleId = $props.id();
	const title = $derived(project ? resolveLocale(project.title, locale) : 'Transit');

	function figure(metric: HeroMetric): { label: string; value: string; unit?: string } {
		if (metric.key === 'vehicles') {
			return { label: resolveLocale(dashboard.vehiclesLabel, locale), value: intl.number(locale).format(metric.value) };
		}
		if (metric.key === 'delay') {
			const digits = metric.value % 1 ? 1 : 0;
			return {
				label: resolveLocale(dashboard.delayLabel, locale),
				value: intl.number(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(metric.value),
				unit: 's',
			};
		}
		return {
			label: resolveLocale(dashboard.routesLabel, locale),
			value: intl.number(locale).format(metric.value),
			unit:
				metric.total == null
					? undefined
					: fillTemplate(resolveLocale(t.routesOf, locale), {
							value: '',
							total: intl.number(locale).format(metric.total),
						}).trim(),
		};
	}
	const figures = $derived(heroData.metrics.map(figure));
</script>

{#snippet transitMedia()}
	{#if project?.image}
		<div class="hero-transit__shots">
			<ProjectHeroPreview
				{project}
				preset="hero-1200"
				alt={resolveLocale(t.shotAlt, locale)}
				eager
				sizes="(min-width: 1024px) 34vw, 92vw"
				secondarySizes="(min-width: 1024px) 12vw, 30vw"
			/>
		</div>
	{/if}
{/snippet}

{#snippet transitSubtitle()}
	<p class="hero-transit__line">{cardLine}</p>
{/snippet}

{#snippet transitProof()}
	<div class="hero-transit__proof" data-testid="hero-transit-proof" data-state={readingState} aria-busy={refreshing}>
		<Separator variant="hand-drawn" class="absolute inset-x-0 -top-[4px]" data-testid="content-divider" />
		<div class="hero-transit__top">
			<p class="hero-transit__state" data-testid="hero-transit-state" id="{titleId}-state">
				{#if stateLine.word}<span class="hero-transit__word">{stateLine.word}</span>{' · '}{/if}{stateLine.text}
			</p>
			{#if readingState !== 'demo'}
				<Button
					variant="outline"
					size="cta"
					class="hero-transit__refresh"
					data-testid="hero-refresh"
					aria-label={resolveLocale(refreshing ? t.refreshingName : t.refreshName, locale)}
					aria-disabled={refreshing ? 'true' : undefined}
					data-busy={refreshing ? 'true' : undefined}
					onclick={() => { if (!refreshing) onRefresh(); }}
				>
					<RefreshCw class="hero-transit__refresh-icon size-[18px]" aria-hidden="true" focusable="false" />
					<span>{resolveLocale(refreshing ? t.refreshing : t.refresh, locale)}</span>
				</Button>
			{/if}
		</div>

		<dl class="hero-transit__figs" data-testid="hero-transit-figures" aria-describedby="{titleId}-state">
			{#each figures as fig (fig.label)}
				<div class="hero-transit__fig" data-testid="hero-transit-figure">
					<dt>{fig.label}</dt>
					<dd><Separator variant="hand-drawn" class="transit-figure-divider absolute inset-x-0 -top-[4px]" data-testid="content-divider" /><span class="hero-transit__val">{fig.value}</span>{#if fig.unit}{' '}<small>{fig.unit}</small>{/if}</dd>
				</div>
			{/each}
		</dl>

		{#if readingState === 'demo' || readingState === 'failure'}
			<p class="hero-transit__regen">
				<Button variant="outline" size="cta" data-testid="hero-regenerate" onclick={onRegenerate}>{regenerateLabel}</Button>
			</p>
		{/if}
		<p class="sr-only" aria-live="polite" data-testid="hero-transit-announcement">{announcement}</p>
	</div>
{/snippet}

<ProjectCardShell
	{title}
	excerpt={project ? resolveLocale(project.oneLiner, locale) : undefined}
	{project}
	fixedMediaHeight={false}
	cardClass="hero-transit"
	cardTestId="hero-transit-card"
	mediaTestId="hero-transit-shots"
	bodyClass="hero-transit__body"
	titleClass="hero-transit__title"
	excerptClass="hero-transit__text"
	media={project?.image ? transitMedia : undefined}
	afterTitle={transitSubtitle}
	bodyExtra={transitProof}
/>

<style>
	/* The card's words and figures follow its own width, not the window's. */
	:global(.hero-transit) {
		container: hero-transit / inline-size;
	}

	.hero-transit__shots {
		aspect-ratio: 2.2857;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--radius-md);
	}

	:global(.hero-transit__body) {
		padding-bottom: 0.875rem;
	}

	.hero-transit__line {
		font-size: var(--text-small);
		color: var(--muted-foreground);
	}

	/* A ruled group inside the card, closed by the card's foot rule (never a second frame). */
	.hero-transit__proof {
		position: relative;
		display: grid;
		gap: 0.75rem;
		margin-top: 0.5rem;
		padding-top: 0.75rem;
	}

	.hero-transit__top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}

	.hero-transit__state {
		flex: 1 1 14rem;
		min-width: 0;
		font-size: var(--text-small);
		line-height: 1.45;
		color: var(--foreground);
	}

	.hero-transit__word {
		font-weight: 600;
	}

	:global(.hero-transit__refresh[data-busy='true'] .hero-transit__refresh-icon) {
		animation: hero-transit-turn 0.9s cubic-bezier(0.45, 0, 0.55, 1) 1;
	}

	@keyframes hero-transit-turn {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.hero-transit__refresh[data-busy='true'] .hero-transit__refresh-icon) {
			animation: none;
		}
	}

	.hero-transit__figs {
		display: grid;
		/* One equal column per figure: a live reading may come without a delay. */
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 0.75rem;
		margin: 0;
	}

	.hero-transit__proof[aria-busy='true'] .hero-transit__figs {
		opacity: 0.6;
	}

	.hero-transit__fig {
		--figure-value-size: clamp(1.375rem, 5.2cqi, 2.25rem);

		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 2px;
		min-width: 0;
	}

	.hero-transit__fig dt {
		grid-area: 2 / 1;
		font-size: var(--text-small);
		line-height: 1.3;
		color: var(--muted-foreground);
	}

	/* Reserve the value line and its baseline even when the parser has only reached the label. */
	.hero-transit__fig::before {
		content: '\200b';
	}

	.hero-transit__fig::before,
	.hero-transit__fig dd {
		grid-area: 1 / 1;
		font-family: var(--font-heading);
		font-size: var(--figure-value-size);
		font-weight: 700;
		line-height: 1.1;
	}

	.hero-transit__fig dd {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.25em;
		row-gap: 0.125rem;
		min-width: 0;
		margin: 0;
		letter-spacing: -0.01em;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}

	.hero-transit__val {
		white-space: nowrap;
	}

	.hero-transit__fig dd small {
		font-size: 0.55em;
		font-weight: 600;
		color: var(--secondary-foreground);
		white-space: nowrap;
	}

	/* A narrow card: one row per figure, the name beside its value. */
	.hero-transit__fig :global(.transit-figure-divider) { display: none; }
	@container hero-transit (max-width: 459px) {
		.hero-transit__fig :global(.transit-figure-divider) { display: block; }
		.hero-transit__figs {
			grid-auto-flow: row;
			gap: 0;
		}
		.hero-transit__fig {
			--figure-value-size: 1.5rem;

			grid-template-columns: minmax(0, 1fr) max-content;
			align-items: baseline;
			gap: 0.75rem;
			padding-block: 0.5rem;
		}
		.hero-transit__fig dt {
			grid-area: 1 / 1;
			font-size: var(--text-body);
		}
		.hero-transit__fig::before,
		.hero-transit__fig dd {
			grid-area: 1 / 2;
		}
		.hero-transit__fig dd {
			justify-content: flex-end;
		}
	}

	/* Desktop: the showcase a size up, to match the heading. */
	@media (--desktop-min) {
		:global(.hero-transit__body) {
			padding-bottom: 1rem;
		}
		:global(.hero-transit__title) {
			font-size: clamp(1.75rem, 2.2vw, 2.5rem);
		}
		.hero-transit__line,
		.hero-transit__state,
		.hero-transit__fig dt {
			font-size: var(--text-body);
		}
		:global(.hero-transit__text) {
			font-size: clamp(1.125rem, 1.3vw, 1.375rem);
			line-height: 1.45;
		}
		.hero-transit__fig {
			--figure-value-size: clamp(1.5rem, 4.8cqi, 2.625rem);
		}
	}
</style>
