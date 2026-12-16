<script lang="ts">
	import type { BlogPost } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { siteLabels } from '#lib/content/site-labels.ts';
	import { blueprintScrub } from '@yesid/motion/utils/blueprintScrub';
	import { createListingFilters } from '#lib/components/shared/listing-filters.svelte.ts';
	import BlogRow from './BlogRow.svelte';
	import BlogFilterSidebar from './BlogFilterSidebar.svelte';
	import BlogBlueprint from './BlogBlueprint.svelte';
	import { Button } from '@yesid/ui/button';
	import { filterCountText, FilterSummary, SearchInput } from '@yesid/ui/brand';
	import { ListingFrame } from '@yesid/ui/layout';
	import { StateNotice } from '@yesid/ui/feedback';
	import { persisted } from '@yesid/ui/state';

	const locale = getLocale();

	let {
		posts,
		allTags,
		heading,
		subtitle,
		emptyState,
		emptyStateNoPosts,
		accentColor = 'var(--primary)',
		cornerLink = null,
		svgContents = {},
	}: {
		posts: readonly BlogPost[];
		allTags: readonly string[];
		heading: string;
		subtitle: string;
		emptyState: string;
		emptyStateNoPosts: string;
		accentColor?: string;
		cornerLink?: { href: string; label: string; subtitle: string } | null;
		svgContents?: Record<string, string>;
	} = $props();

	const listingChrome = siteLabels.blogChrome.listing;
	const mobileFiltersLabel = resolveLocale(listingChrome.filters.filtersLabel, locale);
	const searchPlaceholder = resolveLocale(listingChrome.searchPlaceholder, locale);
	const countLabel = {
		singular: resolveLocale(siteLabels.ui.resultCount.singular, locale),
		plural: resolveLocale(siteLabels.ui.resultCount.plural, locale),
	};
	const clearLabel = resolveLocale(siteLabels.navChrome.shared.clearFiltersLabel, locale);

	const searchQuery = persisted('blog-q', '');

	const listing = createListingFilters({
		params: ['tag'] as const,
		batchSelector: '[data-batch="blog-item"]',
		getResults: () => filteredPosts,
		onClearLocal: () => {
			searchQuery.value = '';
		},
	});

	// Prerendering cannot read query parameters, so the tag filter applies after hydration.
	let activeTag = $derived(listing.param('tag'));

	// Apply all filters. The route loader already hands the list only its own locale's posts.
	let filteredPosts = $derived.by(() => {
		let result = [...posts];

		if (activeTag) {
			result = result.filter((p) => p.tags.includes(activeTag));
		}

		if (searchQuery.value.trim()) {
			const q = searchQuery.value.trim().toLowerCase();
			result = result.filter((p) => {
				const title = p.title.toLowerCase();
				const excerpt = p.excerpt.toLowerCase();
				const tags = p.tags.join(' ').toLowerCase();
				return title.includes(q) || excerpt.includes(q) || tags.includes(q);
			});
		}

		return result;
	});

	let hasActiveFilters = $derived(
		!!activeTag || searchQuery.value.trim() !== '',
	);
</script>

<!--
  Shared blog listing layout used by BOTH /blog (professional) and /blog/personal.
  Parameterized by category: no category logic inside, just renders what it's given.
  ListingFrame owns the header, search, collapsible filter panel and results column.
-->

<div
	data-testid="blog-listing"
	class="blog-listing w-full"
>
	<ListingFrame
		clipAtHeader={false}
		resultCountText={filterCountText(filteredPosts.length, countLabel, locale)}
		{heading}
		edgeTitle={heading}
		{subtitle}
		onHeaderMount={blueprintScrub}
		filterLabel={mobileFiltersLabel}
		rule="hazard"
	>
		{#snippet blueprint()}
			<BlogBlueprint />
		{/snippet}

		{#snippet search()}
			<div class="blog-search-field">
				<SearchInput
					label={searchPlaceholder}
					placeholder={searchPlaceholder}
					bind:value={searchQuery.value}
					bind:ref={listing.searchRef}
					textSize="body"
					testId="blog-search-sidebar"
				/>
			</div>
			{#if cornerLink}
				{@const isPersonal = cornerLink.href.includes('personal')}
				<div class="blog-corner">
					<Button
						variant={isPersonal ? 'conversion' : 'default'}
						size="cta-sm"
						wrap
						href={localizeHref(cornerLink.href, locale)}
						class="w-full"
						data-testid="blog-corner-link"
					>
						{cornerLink.label}
					</Button>
					<p class="blog-corner__sub">{cornerLink.subtitle}</p>
				</div>
			{/if}
		{/snippet}

		{#snippet filters()}
			<BlogFilterSidebar
				tags={allTags}
				{activeTag}
				onTagSelect={(tag) => listing.setParam('tag', tag)}
			/>
		{/snippet}

		{#if hasActiveFilters}
			<FilterSummary
				count={filteredPosts.length}
				{countLabel}
				{locale}
				{clearLabel}
				onClear={() => listing.clearAll()}
			/>
		{/if}

		{#if filteredPosts.length === 0}
			<!-- Two empty states: "your filters matched nothing" vs "this section has
			     no posts at all" (blaming filters that don't exist reads as a bug). -->
			<StateNotice
				role="status"
				title={posts.length === 0 ? emptyStateNoPosts : emptyState}
				data-testid="blog-empty-state"
			/>
		{:else}
			<div class="flex flex-col gap-4">
				{#each filteredPosts as post (post.slug)}
					<BlogRow
						{post}
						svgContent={svgContents[post.slug] ?? ''}
						{accentColor}
						data-flip-id={post.slug}
					/>
				{/each}
			</div>
		{/if}
	</ListingFrame>
</div>

<style>
	.blog-corner {
		margin-top: 0.75rem;
	}

	.blog-corner__sub {
		margin-top: 0.375rem;
		text-align: center;
		font-size: 0.875rem;
		font-style: italic;
		color: var(--muted-foreground);
	}

	@media (--desktop-min) {
		.blog-listing :global([data-slot='listing-filter-search']) {
			margin-bottom: 1.25rem;
			padding: 0.75rem 0 0;
		}
	}
</style>
