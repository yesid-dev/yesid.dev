<!--
  Shared card frame for listing cards, home proof cards, and the hero transit showcase.
  Each card contains its own links inside an interactive Card surface.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card } from '@yesid/ui/card';
	import { Separator } from '@yesid/ui/separator';
	import { cn } from '@yesid/ui/cn';
	import type { ProjectSummary } from '#lib/types.ts';
	import ProjectCardLinks from '#lib/components/shared/ProjectCardLinks.svelte';

	let {
		title,
		excerpt,
		project,
		headingTag = 'h2',
		fixedMediaHeight = true,
		cardClass = '',
		cardTestId,
		mediaTestId,
		bodyTestId,
		titleTestId,
		excerptTestId,
		linksTestId,
		linkIdPrefix = 'home-project',
		bodyClass = '',
		titleClass = '',
		excerptClass = '',
		linksClass = '',
		media,
		afterTitle,
		bodyExtra,
		details,
	}: {
		title: string;
		excerpt?: string;
		project?: ProjectSummary;
		headingTag?: 'h2' | 'h3';
		fixedMediaHeight?: boolean;
		cardClass?: string;
		cardTestId?: string;
		mediaTestId?: string;
		bodyTestId?: string;
		titleTestId?: string;
		excerptTestId?: string;
		linksTestId?: string;
		linkIdPrefix?: string;
		bodyClass?: string;
		titleClass?: string;
		excerptClass?: string;
		linksClass?: string;
		media?: Snippet;
		afterTitle?: Snippet;
		bodyExtra?: Snippet;
		details?: Snippet;
	} = $props();

	const titleId = $props.id();
</script>

<Card
	interactive
	class={cn('project-shell gap-0 py-0', fixedMediaHeight && 'project-shell--fixed-media', cardClass)}
	data-testid={cardTestId}
	role="group"
	aria-labelledby={titleId}
>
	{#if media}
		<div class="project-shell__zone" data-testid={mediaTestId}>
			{@render media()}
		</div>
	{/if}

	<div class={cn('project-shell__body', bodyClass)} data-testid={bodyTestId}>
		<svelte:element
			this={headingTag}
			id={titleId}
			class={cn('project-shell__title', titleClass)}
			data-testid={titleTestId}
		>
			{title}
		</svelte:element>

		{@render afterTitle?.()}

		{#if excerpt}
			<p class={cn('project-shell__excerpt', excerptClass)} data-testid={excerptTestId}>
				{excerpt}
			</p>
		{/if}

		{@render bodyExtra?.()}
	</div>

	{@render details?.()}

	{#if project}
		<div class={cn('project-shell__links', linksClass)} data-testid={linksTestId}>
			<Separator variant="hand-drawn" class="absolute inset-x-0 -top-[4px]" data-testid="content-divider" />
			<ProjectCardLinks {project} testIdPrefix={linkIdPrefix} />
		</div>
	{/if}
</Card>

<style>
	.project-shell__zone {
		padding: 1rem 1rem 0.75rem;
	}

	.project-shell__zone :global([data-testid='project-hero-preview']) {
		aspect-ratio: 2.2857;
		height: auto;
		border-radius: var(--radius-md);
	}

	.project-shell__body {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		padding: 1.25rem 1.5rem 0.25rem;
	}

	.project-shell__title {
		margin: 0;
		font-family: var(--font-heading);
		font-size: var(--text-card-title);
		font-weight: 800;
		line-height: 1.1;
		color: var(--foreground);
	}

	.project-shell__excerpt {
		font-size: var(--text-card-body);
		line-height: 1.5;
		color: var(--foreground);
	}

	.project-shell__links {
		position: relative;
		margin-top: auto;
		padding: 0.25rem 1.5rem;
	}

	.project-shell__links:not(:has(li)) {
		display: none;
	}

	@media (--tablet-min) {
		.project-shell__zone {
			padding: 1.25rem 1.25rem 1rem;
		}

		:global(.project-shell--fixed-media) .project-shell__zone {
			height: 16rem;
			overflow: hidden;
		}

		:global(.project-shell--fixed-media) .project-shell__zone :global([data-testid='project-hero-preview']) {
			aspect-ratio: auto;
			height: 100%;
		}

		.project-shell__body {
			padding: 1.5rem 1.75rem 0.25rem;
		}

		.project-shell__title {
			font-size: calc(var(--text-card-title) + 0.25rem);
		}

		.project-shell__links {
			padding: var(--shell-links-tablet-py, 0.25rem) 1.75rem;
		}
	}
</style>
