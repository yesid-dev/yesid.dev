<!--
  Related-projects + stack fragment shared by the service detail desktop rail and mobile block.
  The rail also opens with the prices; below desktop the page places that card itself.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { Locale, ProjectSummary, ServicePrice } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { boop, pressBounce } from '@yesid/motion/actions';
	import { CollapsibleSection, SectionIcon } from '@yesid/ui/brand';
	import TechStackSlabs from '#lib/components/shared/TechStackSlabs.svelte';
	import RailCardLink from './RailCardLink.svelte';
	import ServicePricesCard from './ServicePricesCard.svelte';

	let {
		variant,
		prices = [],
		stack,
		relatedProjects,
		locale,
		stackLabel,
		relatedProjectsHeading,
		relatedProjectsAria,
		seeAllProjectsLabel,
	}: {
		variant: 'desktop' | 'mobile';
		prices?: readonly ServicePrice[];
		stack: readonly string[];
		relatedProjects: readonly ProjectSummary[];
		locale: Locale;
		stackLabel: string;
		relatedProjectsHeading: string;
		relatedProjectsAria: string;
		seeAllProjectsLabel: string;
	} = $props();

	const mountVariant = untrack(() => variant);
	const stackAnchor = mountVariant === 'mobile' ? 'svc-stack' : undefined;
	const relatedAnchor = mountVariant === 'mobile' ? 'svc-related' : undefined;
</script>

{#if prices.length}
	<ServicePricesCard {prices} {locale} />
{/if}

{#if relatedProjects.length}
	<CollapsibleSection
		title="{relatedProjectsHeading} ({relatedProjects.length})"
		anchor={relatedAnchor}
		open={true}
	>
		{#snippet icon()}
			<SectionIcon name="briefcase" class="h-4 w-4 shrink-0 text-primary" />
		{/snippet}
		<nav class="projects-list" aria-label={relatedProjectsAria}>
			{#each relatedProjects as project}
				<a
					href={localizeHref(`/projects/${project.slug}`, locale)}
					class="project-link tap-press"
					use:boop={{ scale: 1.02, timing: 150 }}
					use:pressBounce
				>
					<span class="project-dot first-line-bullet" aria-hidden="true"></span>
					<span class="project-name">{resolveLocale(project.title, locale)}</span>
				</a>
			{/each}
		</nav>
		<RailCardLink href={localizeHref('/projects', locale)} label={seeAllProjectsLabel} />
	</CollapsibleSection>
{/if}

{#if stack?.length}
	<CollapsibleSection title="{stackLabel} ({stack.length})" anchor={stackAnchor} open={true}>
		{#snippet icon()}
			<SectionIcon name="layers" class="h-4 w-4 shrink-0 text-primary" />
		{/snippet}
		<TechStackSlabs items={stack} class="mb-3" />
	</CollapsibleSection>
{/if}

<style>
	.projects-list {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.project-link {
		display: flex;
		align-items: flex-start;
		gap: 0.625rem;
		padding: 0.625rem 0.75rem;
		text-decoration: none;
		color: var(--foreground);
		font-size: var(--text-body);
		font-weight: 500;
		border-radius: var(--radius-md);
		transition: background var(--duration-fast), color var(--duration-fast);
	}
	.project-link:hover {
		background: color-mix(in srgb, var(--primary) 8%, transparent);
	}
	.project-link:hover .project-name {
		color: var(--primary);
	}

	.project-dot {
		background: var(--primary);
	}

	.project-name {
		transition: color var(--duration-fast);
	}
</style>
