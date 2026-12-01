<!--
  Home project card: screenshots, title, one-line result, up to three key facts from the
  case study's "At a glance" section, and project links.
-->
<script lang="ts">
	import { Separator } from '@yesid/ui/separator';
	import type { ProjectSummary } from '#lib/types.ts';
	import type { GlanceFact } from '#lib/utils/glance-facts.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import ProjectHeroPreview from '#lib/components/projects/ProjectHeroPreview.svelte';
	import ProjectCardShell from '#lib/components/projects/ProjectCardShell.svelte';

	let { project, facts = [] }: { project: ProjectSummary; facts?: readonly GlanceFact[] } = $props();

	const locale = getLocale();
	const title = $derived(resolveLocale(project.title, locale));
</script>

{#snippet preview()}
	{#if project.image}
		<ProjectHeroPreview
			{project}
			preset="hero-1200"
			decorative
			sizes="(min-width: 1024px) 30vw, 80vw"
			secondarySizes="(min-width: 1024px) 10vw, 25vw"
		/>
	{/if}
{/snippet}

{#snippet glanceFacts()}
	{#if facts.length > 0}
		<dl class="home-card__facts" data-testid="proof-card-facts">
			{#each facts.slice(0, 3) as fact (fact.label)}
				<div>
					<dt>{fact.label}</dt>
					<dd><Separator variant="hand-drawn" class="absolute inset-x-0 -top-[4px]" data-testid="content-divider" />{fact.value}</dd>
				</div>
			{/each}
		</dl>
	{/if}
{/snippet}

<ProjectCardShell
	{title}
	excerpt={resolveLocale(project.oneLiner, locale)}
	{project}
	headingTag="h3"
	cardClass="home-card w-full h-full"
	cardTestId="proof-card"
	mediaTestId="proof-card-image"
	bodyTestId="proof-card-head"
	titleTestId="proof-card-title"
	excerptTestId="proof-excerpt"
	linksTestId="proof-card-links"
	titleClass="home-card__title"
	excerptClass="home-card__text"
	media={preview}
	details={glanceFacts}
/>

<style>
	/* The case study's facts: a labelled list, one fact a row. */
	.home-card__facts {
		display: grid;
		margin: 0.5rem 0 0;
		padding: 0 1.5rem 0.875rem;
	}

	.home-card__facts > div {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 9.5rem) minmax(0, 1fr);
		gap: 0.25rem 1rem;
		padding-block: 0.5rem;
	}

	.home-card__facts dt {
		font-size: var(--text-small);
		line-height: 1.5;
		color: var(--muted-foreground);
	}

	.home-card__facts dd {
		margin: 0;
		font-size: var(--text-small);
		line-height: 1.5;
		color: var(--foreground);
	}

	@media (max-width: 479px) {
		.home-card__facts > div {
			grid-template-columns: minmax(0, 1fr);
			gap: 2px;
		}
	}

	@media (--tablet-min) {
		.home-card__facts {
			padding: 0 1.75rem 1rem;
		}
	}
</style>
