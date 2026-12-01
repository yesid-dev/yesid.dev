<script lang="ts">
	import type { Project } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { CollapsibleSection, SectionIcon } from '@yesid/ui/brand';
	import BlockRenderer from '#lib/components/cms/BlockRenderer.svelte';
	import type { PreparedTables } from '#lib/components/cms/blocks/Table.svelte';

	let {
		project,
		codeHighlights,
		preparedTables,
	}: {
		project: Project;
		/** block.id -> server-highlighted HTML ($lib/server/code-highlights). */
		codeHighlights?: Readonly<Record<string, string>>;
		/** block.id -> server-sanitized table rows. */
		preparedTables?: PreparedTables;
	} = $props();

	const locale = getLocale();
	const title = resolveLocale(sitePageLabels.projectsChrome.detail.glance.overview, locale);
</script>

<div data-testid="project-overview-card">
	<CollapsibleSection {title} open={true}>
		{#snippet icon()}
			<SectionIcon name="eye" />
		{/snippet}
		<div class="glance-overview text-body leading-[1.7]">
			<BlockRenderer doc={resolveLocale(project.description, locale)} {codeHighlights} {preparedTables} />
		</div>
	</CollapsibleSection>
</div>

<style>
	.glance-overview {
		color: var(--secondary-foreground);
	}
</style>
