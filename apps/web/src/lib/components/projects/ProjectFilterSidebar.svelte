<!--
  Listing filter panel for the /projects page.
  Shows Services + Tech Stack sections delegated to FilterGroup.
-->
<script lang="ts">
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { FilterGroup, FilterSection } from '@yesid/ui/brand';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';

	const locale = getLocale();

	let {
		serviceIds,
		serviceMap,
		stack = [],
		activeService = null,
		activeStack = null,
		onServiceSelect,
		onStackSelect,
	}: {
		serviceIds: readonly string[];
		serviceMap: Map<string, string>;
		stack?: readonly string[];
		activeService: string | null;
		activeStack?: string | null;
		onServiceSelect: (serviceId: string | null) => void;
		onStackSelect?: (stack: string | null) => void;
	} = $props();

	const filters = sitePageLabels.projectsChrome.listing.filters;
	const allLabel = resolveLocale(filters.allLabel, locale);
</script>

<aside data-testid="project-filter-sidebar">
	<FilterSection>
		<FilterGroup
			label={resolveLocale(filters.services, locale)}
			items={serviceIds.map((id) => ({ key: id, label: serviceMap.get(id) ?? id }))}
			activeKey={activeService}
			{allLabel}
			allowDeselect={true}
			collapsible={true}
			onSelect={(key) => onServiceSelect(key)}
			testIdPrefix="service-filter"
		/>
	</FilterSection>

	{#if stack.length > 0 && onStackSelect}
		<FilterSection>
			<FilterGroup
				label={resolveLocale(filters.techStack, locale)}
				items={stack.map((s) => ({ key: s, label: s }))}
				activeKey={activeStack}
				{allLabel}
				allowDeselect={true}
				collapsible={true}
				startOpen={false}
				onSelect={(key) => onStackSelect(key)}
				testIdPrefix="stack-filter"
			/>
		</FilterSection>
	{/if}
</aside>
