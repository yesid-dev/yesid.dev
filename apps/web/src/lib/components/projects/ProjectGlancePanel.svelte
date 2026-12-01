<!--
  Glance rail for the project detail page. Desktop right rail: Overview / Stack / Services
  (Impact sits in the left rail, links in the header). Mobile block below the sections:
  Impact / Stack / Services (Overview sits above the sections).
-->
<script lang="ts">
	import type { Project, Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { CollapsibleSection, SectionIcon } from '@yesid/ui/brand';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import type { PreparedTables } from '#lib/components/cms/blocks/Table.svelte';
	import TechStackSlabs from '#lib/components/shared/TechStackSlabs.svelte';
	import ServiceBadge from './ServiceBadge.svelte';
	import ProjectImpactCard from './ProjectImpactCard.svelte';
	import ProjectOverviewCard from './ProjectOverviewCard.svelte';

	const locale = getLocale();
	const glanceChrome = sitePageLabels.projectsChrome.detail.glance;
	const glanceStackTitle = resolveLocale(glanceChrome.stack, locale);
	const glanceServicesTitle = resolveLocale(glanceChrome.services, locale);

	let {
		project,
		services,
		serviceSvgContents = {},
		mobile = false,
		codeHighlights,
		preparedTables,
	}: {
		project: Project;
		services: Service[];
		serviceSvgContents?: Record<string, string>;
		/** Mobile variant: no Overview (the page puts it above the sections), Impact included. */
		mobile?: boolean;
		/** block.id -> server-highlighted HTML ($lib/server/code-highlights). */
		codeHighlights?: Readonly<Record<string, string>>;
		/** block.id -> server-sanitized table rows. */
		preparedTables?: PreparedTables;
	} = $props();

	const hasServices = $derived(services.length > 0);
</script>

<div
	class="glance-rail scrollbar-hidden reading-support"
	data-testid="project-glance-panel{mobile ? '-mobile' : ''}"
>
	{#if !mobile}
		<div class="mb-4"><ProjectOverviewCard {project} {codeHighlights} {preparedTables} /></div>
	{/if}

	{#if mobile}
		<div class="mb-4"><ProjectImpactCard {project} columns={1} /></div>
	{/if}

	{#if project.stack.length > 0}
		<div data-toc={mobile ? 'glance-stack' : undefined} class="mb-4">
			<CollapsibleSection title="{glanceStackTitle} ({project.stack.length})" open={true}>
				{#snippet icon()}
					<SectionIcon name="layers" />
				{/snippet}
				<TechStackSlabs items={project.stack} />
			</CollapsibleSection>
		</div>
	{/if}

	{#if hasServices}
		<div data-toc={mobile ? 'glance-services' : undefined} class="mb-4">
			<CollapsibleSection title="{glanceServicesTitle} ({services.length})" open={true}>
				{#snippet icon()}
					<SectionIcon name="grid" />
				{/snippet}
				<div class="flex flex-col gap-2 px-2 py-1">
					{#each services as service}
						<ServiceBadge {service} svgContent={serviceSvgContents[service.id] ?? ''} />
					{/each}
				</div>
			</CollapsibleSection>
		</div>
	{/if}
</div>

<style>
	.glance-rail {
		overflow-x: hidden;
		padding-bottom: 1rem;
	}
</style>
