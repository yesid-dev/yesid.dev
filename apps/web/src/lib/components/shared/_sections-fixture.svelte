<script lang="ts">
	import { CollapsibleSection, SectionsToggle } from '@yesid/ui/brand';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { resolveLabels } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	let { count = 2, activeEffect }: { count?: number; activeEffect?: 'glow' | 'none' } = $props();
	const locale = getLocale();
</script>
<SectionsToggle copy={resolveLabels(sitePageLabels.ui.sections, locale)} {activeEffect} />
{#each Array.from({ length: count }) as _, index}
	<CollapsibleSection title={`Section ${index + 1}`} anchor={`section-${index}`} open={true}>
		<p>Body {index + 1}</p>
	</CollapsibleSection>
{/each}
