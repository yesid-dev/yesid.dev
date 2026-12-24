<script module lang="ts">
	import type { Action } from 'svelte/action';
	import { equalizeRows } from '#lib/utils/equalize-rows.ts';

	/** Align a group of cards. Containers choose the group; the card owns its rows. */
	export const alignProjectCards: Action<HTMLElement> = (node) => {
		const alignment = equalizeRows(node, [
			'.project-card-title',
			'.project-card-excerpt',
			'.project-card-service',
			'.project-card-services',
			'.project-card-links',
		]);
		return { destroy: () => alignment?.destroy?.() };
	};
</script>

<!--
  Listing project card built on ProjectCardShell: interactive Card with framed screenshots (or
  digital-infrastructure blueprint fallback), title, excerpt, services list, and named proof links.
-->
<script lang="ts">
	import type { ProjectSummary, Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { pointerHover } from '#lib/motion/actions/pointerHover.ts';
	import SvgIcon from '#lib/components/brand/SvgIcon.svelte';
	import { cn } from '@yesid/ui/cn';
	import { serviceLineColor } from '#lib/utils/service-colors.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { localeCopy } from '#lib/locales/index.ts';
	import ProjectHeroPreview from './ProjectHeroPreview.svelte';
	import ProjectCardShell from './ProjectCardShell.svelte';
	import digitalDesktopBlueprint from '#lib/assets/project-fallbacks/digital-desktop.svg?raw';
	import digitalMobileBlueprint from '#lib/assets/project-fallbacks/digital-mobile.svg?raw';

	const locale = getLocale();

	// Rendered pane widths per breakpoint on /projects: a split card gives the phone screenshot
	// ~25vw on mobile, so sizing per pane avoids over-downloading the LCP image.
	const MEDIA_SIZES = {
		single: '(min-width: 1280px) 35vw, (min-width: 1024px) 63vw, (min-width: 768px) 90vw, 82vw',
		primary: '(min-width: 1280px) 26vw, (min-width: 1024px) 52vw, 72vw',
		secondary: '(min-width: 1280px) 12vw, (min-width: 1024px) 18vw, (min-width: 768px) 24vw, 30vw',
	} as const;

	export interface ProjectCardProps {
		project: ProjectSummary;
		services?: readonly Service[];
		serviceSvgContents?: Record<string, string>;
		/** Forward first-card loading priority to the media preview. */
		eager?: boolean;
		class?: string;
		[key: string]: unknown;
	}

	let {
		project,
		services = [],
		serviceSvgContents = {},
		eager = false,
		class: className = '',
		...rest
	}: ProjectCardProps = $props();

	let cardHovered = $state(false);

	let projectServices = $derived(
		project.relatedServices
			.map((id) => services.find((s) => s.id === id))
			.filter((s): s is Service => !!s),
	);

	const servicesLabel = sitePageLabels.projectsChrome.listing.filters.services;
	const progressLabel = localeCopy[locale].projects.workInProgress;
	const title = $derived(resolveLocale(project.title, locale));
	const excerpt = $derived(resolveLocale(project.oneLiner, locale));
	const secondaryAlt = $derived(`${title} ${resolveLocale(sitePageLabels.a11y.phoneView, locale)}`);
</script>

<article
	class={cn('project-card group relative block h-full', className)}
	data-testid="project-card"
	data-flip-id={project.slug}
	data-batch="project-item"
	use:pointerHover={(hovering) => (cardHovered = hovering)}
	{...rest}
>
	<ProjectCardShell
		{title}
		{excerpt}
		{project}
		cardClass="project-card-surface h-full"
		mediaTestId="project-card-image"
		bodyTestId="project-card-body"
		titleTestId="project-card-title"
		excerptTestId="project-card-excerpt"
		linksTestId="project-card-links"
		linkIdPrefix="project-card"
		titleClass="project-card-title"
		excerptClass="project-card-excerpt"
		linksClass="project-card-links"
	>
		{#snippet media()}
			{#if project.image}
				<ProjectHeroPreview
					{project}
					preset="card-600"
					alt={title}
					{secondaryAlt}
					{eager}
					sizes={project.imageSecondary ? MEDIA_SIZES.primary : MEDIA_SIZES.single}
					secondarySizes={MEDIA_SIZES.secondary}
				/>
			{:else}
				<div class="project-card-blueprint relative">
					<div
						class="blueprint-art blueprint-art--desktop"
						data-testid="project-blueprint-fallback"
						aria-hidden="true"
					>
						{@html digitalDesktopBlueprint}
					</div>
					<div class="blueprint-art blueprint-art--mobile" aria-hidden="true">
						{@html digitalMobileBlueprint}
					</div>
				</div>
			{/if}
		{/snippet}

		{#snippet bodyExtra()}
			{#if project.status === 'wip'}
				<p class="project-card-status">{progressLabel}</p>
			{/if}
		{/snippet}

		{#snippet details()}
			{#if projectServices.length > 0}
				<div class="project-card-services-wrap">
					<ul
						class="project-card-services"
						data-testid="project-card-services"
						aria-label={resolveLocale(servicesLabel, locale)}
					>
						{#each projectServices as service}
							{@const svgContent = serviceSvgContents[service.id]}
							<li
								class="project-card-service"
								data-testid="project-card-service"
								style="border-color: color-mix(in srgb, var(--primary) 35%, transparent);"
							>
								{#if svgContent}
									<div class="service-badge-icon" aria-hidden="true">
										<SvgIcon
											{svgContent}
											size={28}
											framed={false}
											trigger="scroll"
											hovered={cardHovered}
										/>
									</div>
								{/if}
								<span class="project-card-meta">
									<span
										class="first-line-bullet"
										style="background: {serviceLineColor(service.id)};"
										aria-hidden="true"
									></span>
									<span>{resolveLocale(service.title, locale)}</span>
								</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		{/snippet}
	</ProjectCardShell>
</article>

<style>
	.project-card {
		--shell-links-tablet-py: 1rem;
	}

	.project-card-status {
		margin-top: 0.5rem;
		font-family: var(--font-mono);
		font-size: var(--text-small);
		color: var(--muted-foreground);
	}

	/* From tablet up: a fixed 2x2, filled column by column. One service sits in the first cell,
	   two stack, three or four fill both columns. Pills fill their cell's width; alignProjectCards
	   gives every pill the tallest pill's height, so all pills match. */
	.project-card-services {
		display: grid;
		grid-auto-flow: column;
		grid-template-rows: repeat(2, auto);
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-content: start;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.project-card-services-wrap {
		padding: 0.5rem 1.5rem 0.875rem;
	}

	/* Labels wrap between words only, overriding the global break-word. */
	.project-card-service {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
		max-width: 100%;
		word-break: normal;
		overflow-wrap: normal;
		border: 1px solid;
		border-radius: var(--radius-pill);
		background: var(--card);
		padding: 0.375rem 0.5rem;
	}

	.project-card-meta {
		display: inline-flex;
		min-width: 0;
		align-items: flex-start;
		gap: 0.375rem;
		font-family: var(--font-mono);
		font-size: var(--text-card-meta);
		line-height: 1.25;
		color: var(--foreground);
	}

	/* Phones stack every service in one column. */
	@media (--tablet-max) {
		.project-card-services {
			grid-auto-flow: row;
			grid-template-rows: none;
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.project-card-blueprint {
		aspect-ratio: 2.2857;
		color: var(--primary);
		background-image:
			linear-gradient(color-mix(in srgb, var(--primary) 10%, transparent) 1px, transparent 1px),
			linear-gradient(90deg, color-mix(in srgb, var(--primary) 10%, transparent) 1px, transparent 1px),
			linear-gradient(color-mix(in srgb, var(--primary) 5%, transparent) 1px, transparent 1px),
			linear-gradient(90deg, color-mix(in srgb, var(--primary) 5%, transparent) 1px, transparent 1px);
		background-size:
			96px 96px,
			96px 96px,
			24px 24px,
			24px 24px;
	}

	.blueprint-art {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.5rem;
		opacity: 0.6;
		transition: opacity 300ms;
	}

	.project-card:hover .blueprint-art,
	.project-card:active .blueprint-art {
		opacity: 0.85;
	}

	.blueprint-art :global(svg) {
		width: 100%;
		height: 100%;
	}

	.blueprint-art--desktop {
		display: none;
	}

	@media (--tablet-min) {
		.blueprint-art--desktop {
			display: flex;
		}

		.blueprint-art--mobile {
			display: none;
		}

		.project-card-blueprint {
			aspect-ratio: auto;
			height: 100%;
		}

		.project-card-services-wrap {
			padding: 0.5rem 1.75rem 1rem;
		}
	}
</style>
