<!--
  Listing filter panel: date range + tag filters.

  WHY: button groups are delegated to FilterGroup so active selection styles live in
  one place. Date range uses the kit Collapsible primitive for accessible disclosure.
-->
<script lang="ts">
	import { topicLabel } from '#lib/utils/blog-topics.ts';
	import { onMount } from 'svelte';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { ChevronToggle, FilterGroup, FilterSection } from '@yesid/ui/brand';
	import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@yesid/ui/collapsible';
	import { Input } from '@yesid/ui/input';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';

	const locale = getLocale();
	const labels = sitePageLabels.blogChrome.listing.filters;
	const allLabel = resolveLocale(labels.allLabel, locale);

	let dateOpen = $state(true);
	let dateReady = $state(false);
	// SSR exposes the fields, but the JS disclosure cannot accept activation until mounted.
	onMount(() => {
		dateReady = true;
	});

	let {
		tags,
		activeTag = null,
		onTagSelect,
		dateFrom = $bindable(''),
		dateTo = $bindable(''),
	}: {
		tags: readonly string[];
		activeTag: string | null;
		onTagSelect: (tag: string | null) => void;
		dateFrom?: string;
		dateTo?: string;
	} = $props();
</script>

<aside data-testid="blog-filter-sidebar">
	<FilterSection>
		<Collapsible bind:open={dateOpen}>
			<CollapsibleTrigger
				disabled={!dateReady}
				class="flex min-h-11 w-full items-center justify-between label-section text-sm font-semibold transition-colors hover:text-[var(--foreground)]"
			>
				{resolveLocale(labels.dateRange, locale)}
				<ChevronToggle open={dateOpen} size="sm" direction="down" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div class="mt-2 flex flex-col gap-1.5">
					<label class="text-sm text-[var(--muted-foreground)]">
						{resolveLocale(labels.from, locale)}
						<Input
							type="date"
							bind:value={dateFrom}
							class="mt-0.5 rounded bg-background px-2 py-1.5 text-base"
						/>
					</label>
					<label class="text-sm text-[var(--muted-foreground)]">
						{resolveLocale(labels.to, locale)}
						<Input
							type="date"
							bind:value={dateTo}
							class="mt-0.5 rounded bg-background px-2 py-1.5 text-base"
						/>
					</label>
				</div>
			</CollapsibleContent>
		</Collapsible>
	</FilterSection>

	<FilterSection>
		<FilterGroup
			label={resolveLocale(labels.tags, locale)}
			items={tags.map((tag) => ({ key: tag, label: topicLabel(tag, locale) }))}
			activeKey={activeTag}
			{allLabel}
			allowDeselect={false}
			collapsible={true}
			startOpen={false}
			onSelect={onTagSelect}
		/>
	</FilterSection>
</aside>
