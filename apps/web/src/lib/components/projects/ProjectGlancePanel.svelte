<!--
  Glance rail for the project detail page. Desktop right rail: Overview / Stack / Services
  (Impact sits in the left rail, links in the header). Mobile block below the sections:
  Impact / Stack / Services (Overview sits above the sections).
-->
<script lang="ts">
  import type { Project, Service } from '#lib/types.ts';
  import { resolveLocale } from '#lib/utils/locale.ts';
  import { getLocale } from '#lib/utils/locale-context.ts';

  const locale = getLocale();
  import { CollapsibleSection, SectionIcon } from '@yesid/ui/brand';
  import ServiceBadge from './ServiceBadge.svelte';
  import { siteLabels } from '#lib/content/index.ts';
  import ProjectImpactCard from './ProjectImpactCard.svelte';
  import ProjectOverviewCard from './ProjectOverviewCard.svelte';

  const glanceChrome = siteLabels.projectsChrome.detail.glance;
  const glanceStackTitle = resolveLocale(glanceChrome.stack, locale);
  const glanceServicesTitle = resolveLocale(glanceChrome.services, locale);
  let {
    project,
    services,
    serviceSvgContents = {},
    mobile = false,
    codeHighlights,
  }: {
    project: Project;
    services: Service[];
    serviceSvgContents?: Record<string, string>;
    /** Mobile variant: no Overview (the page puts it above the sections), Impact included. */
    mobile?: boolean;
    /** block.id → server-highlighted HTML ($lib/server/code-highlights). */
    codeHighlights?: Readonly<Record<string, string>>;
  } = $props();

  const hasServices = $derived(services.length > 0);
</script>

<!-- Bare rail (no StickyPanel box). -->
<div
  class="glance-rail scrollbar-hidden reading-support"
  data-testid="project-glance-panel{mobile ? '-mobile' : ''}"
>
    {#if !mobile}
      <div class="mb-4"><ProjectOverviewCard {project} {codeHighlights} /></div>
    {/if}

    {#if mobile}
      <div class="mb-4"><ProjectImpactCard {project} columns={1} /></div>
    {/if}

    <!-- Stack -->
    {#if project.stack.length > 0}
      <div data-toc={mobile ? 'glance-stack' : undefined} class="mb-4">
        <CollapsibleSection title="{glanceStackTitle} ({project.stack.length})" open={true}>
          {#snippet icon()}
            <SectionIcon name="layers" />
          {/snippet}
          <div class="stack-pills">
            {#each project.stack as tech}
              <span class="stack-pill">{tech}</span>
            {/each}
          </div>
        </CollapsibleSection>
      </div>
    {/if}

    <!-- Services (SVG badges with morph hover) -->
    {#if hasServices}
      <div data-toc={mobile ? 'glance-services' : undefined} class="mb-4">
        <CollapsibleSection title="{glanceServicesTitle} ({services.length})" open={true}>
          {#snippet icon()}
            <SectionIcon name="grid" />
          {/snippet}
          <div class="flex flex-col gap-2 px-2 py-1">
            {#each services as service}
              <ServiceBadge
                {service}
                svgContent={serviceSvgContents[service.id] ?? ''}
              />
            {/each}
          </div>
        </CollapsibleSection>
      </div>
    {/if}
</div>

<style>
  /* Bare rail without a border/background box and no height cap. */
  .glance-rail {
    overflow-x: hidden;
    padding-bottom: 1rem;
  }

  /* Stack rendered as a literal vertical STACK of connected slabs, mirroring the
     services detail page (visual pun + brand cohesion). */
  .stack-pills {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0;
  }
  .stack-pill {
    font-family: var(--font-mono);
    font-size: var(--text-caption);
    padding: 0.45rem 0.7rem;
    border: 1.5px solid var(--primary);
    border-bottom-width: 0;
    border-radius: 0;
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 5%, transparent);
    cursor: default;
  }
  .stack-pill:first-child {
    border-top-left-radius: var(--radius-md);
    border-top-right-radius: var(--radius-md);
  }
  .stack-pill:last-child {
    border-bottom-width: 1.5px;
    border-bottom-left-radius: var(--radius-md);
    border-bottom-right-radius: var(--radius-md);
  }
</style>
