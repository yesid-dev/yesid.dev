<!--
  Listing filter panel: tag filters delegated to FilterGroup so active selection
  styles live in one place.
-->
<script lang="ts">
	import { topicLabel } from '#lib/utils/blog-topics.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { FilterGroup, FilterSection } from '@yesid/ui/brand';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';

	const locale = getLocale();
	const labels = sitePageLabels.blogChrome.listing.filters;
	const allLabel = resolveLocale(labels.allLabel, locale);

	let {
		tags,
		activeTag = null,
		onTagSelect,
	}: {
		tags: readonly string[];
		activeTag: string | null;
		onTagSelect: (tag: string | null) => void;
	} = $props();
</script>

<aside data-testid="blog-filter-sidebar">
	<FilterSection>
		<FilterGroup
			label={resolveLocale(labels.tags, locale)}
			items={tags.map((tag) => ({ key: tag, label: topicLabel(tag, locale) }))}
			activeKey={activeTag}
			{allLabel}
			allowDeselect={false}
			collapsible={true}
			onSelect={onTagSelect}
		/>
	</FilterSection>
</aside>
