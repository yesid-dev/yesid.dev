<script lang="ts">
	import type { ProjectSummary, ProjectsPageContent, Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { blueprintScrub } from '@yesid/motion/utils/blueprintScrub';
	import { createListingFilters } from '#lib/components/shared/listing-filters.svelte.ts';
	import ProjectCard, { alignProjectCards } from './ProjectCard.svelte';
	import ProjectFilterSidebar from './ProjectFilterSidebar.svelte';
	import ProjectsBlueprint from './ProjectsBlueprint.svelte';
	import { filterCountText, FilterSummary, SearchInput } from '@yesid/ui/brand';
	import { ListingFrame } from '@yesid/ui/layout';
	import { StateNotice } from '@yesid/ui/feedback';
	import { siteLabels } from '#lib/content/site-labels.ts';
	import { persisted } from '@yesid/ui/state';

	const locale = getLocale();

	let {
		projects,
		allStack = [],
		serviceIds,
		services,
		serviceSvgContents,
		projectsPage,
	}: {
		projects: readonly ProjectSummary[];
		allStack?: readonly string[];
		serviceIds: readonly string[];
		services: readonly Service[];
		serviceSvgContents: Record<string, string>;
		projectsPage: ProjectsPageContent;
	} = $props();

	const listingChrome = siteLabels.projectsChrome.listing;
	const listingHeading = $derived(
		resolveLocale(projectsPage.heading, locale) || resolveLocale(listingChrome.heading, locale),
	);
	const searchPlaceholder = resolveLocale(listingChrome.searchPlaceholder, locale);
	const countLabel = {
		singular: resolveLocale(siteLabels.ui.resultCount.singular, locale),
		plural: resolveLocale(siteLabels.ui.resultCount.plural, locale),
	};
	const clearLabel = resolveLocale(siteLabels.navChrome.shared.clearFiltersLabel, locale);
	const mobileFiltersLabel = resolveLocale(listingChrome.filters.filtersLabel, locale);
	const listingIntro = $derived(resolveLocale(projectsPage.intro, locale));
	const emptyStateText = $derived(
		projects.length === 0
			? resolveLocale(projectsPage.emptyStateNoPosts, locale)
			: resolveLocale(projectsPage.emptyState, locale) ||
					resolveLocale(
						{
							en: 'No projects match the selected filters.',
							fr: 'Aucun projet ne correspond aux filtres choisis.',
							es: 'Ningún proyecto coincide con los filtros elegidos.',
						},
						locale,
					),
	);

	// Persist the locale-free search string; URL filters travel through the language switch.
	const searchQuery = persisted('projects-q', '');

	const listing = createListingFilters({
		params: ['service', 'stack'] as const,
		batchSelector: '[data-batch="project-item"]',
		getResults: () => filteredProjects,
		onClearLocal: () => {
			searchQuery.value = '';
		},
	});

	// Filter state is browser-gated: prerendered HTML stays unfiltered and query params apply on hydration.
	let activeService = $derived(listing.param('service'));
	let activeStack = $derived(listing.param('stack'));

	let serviceMap = $derived(
		new Map(services.map((s) => [s.id, resolveLocale(s.title, locale)])),
	);

	// Apply filters: service + stack + search use AND logic.
	let filteredProjects = $derived.by(() => {
		let result = [...projects];

		if (activeService) {
			result = result.filter((p) => p.relatedServices.includes(activeService));
		}

		if (activeStack) {
			result = result.filter((p) => p.stack.includes(activeStack));
		}

		if (searchQuery.value.trim()) {
			const q = searchQuery.value.trim().toLowerCase();
			result = result.filter((p) => {
				const title = resolveLocale(p.title, locale).toLowerCase();
				const oneLiner = resolveLocale(p.oneLiner, locale).toLowerCase();
				const serviceNames = p.relatedServices
					.map((id) => serviceMap.get(id) ?? '')
					.join(' ')
					.toLowerCase();
				const stack = p.stack.join(' ').toLowerCase();
				return title.includes(q) || oneLiner.includes(q) || serviceNames.includes(q) || stack.includes(q);
			});
		}

		return result;
	});

	let hasActiveFilters = $derived(!!activeService || !!activeStack || searchQuery.value.trim() !== '');
</script>

<div data-testid="project-listing" class="w-full">
	<ListingFrame
		clipAtHeader={false}
		resultCountText={filterCountText(filteredProjects.length, countLabel, locale)}
		heading={listingHeading}
		edgeTitle={resolveLocale(siteLabels.pages.projectsEdgeTitle, locale)}
		subtitle={listingIntro}
		onHeaderMount={blueprintScrub}
		filterLabel={mobileFiltersLabel}
		rule="hazard"
	>
		{#snippet blueprint()}
			<ProjectsBlueprint />
		{/snippet}

		{#snippet search()}
			<SearchInput
				label={searchPlaceholder}
				placeholder={searchPlaceholder}
				bind:value={searchQuery.value}
				bind:ref={listing.searchRef}
				textSize="body"
				testId="project-search-sidebar"
			/>
		{/snippet}

		{#snippet filters()}
			<ProjectFilterSidebar
				{serviceIds}
				{serviceMap}
				stack={allStack}
				{activeService}
				{activeStack}
				onServiceSelect={(serviceId) => listing.setParam('service', serviceId)}
				onStackSelect={(stack) => listing.setParam('stack', stack)}
			/>
		{/snippet}

		{#if hasActiveFilters}
			<FilterSummary
				count={filteredProjects.length}
				{countLabel}
				{locale}
				{clearLabel}
				onClear={() => listing.clearAll()}
			/>
		{/if}

		{#if filteredProjects.length === 0}
			<StateNotice role="status" title={emptyStateText} data-testid="work-empty-state" />
		{:else}
			<div class="project-grid" use:alignProjectCards data-ripple-exempt>
				{#each filteredProjects as project, i (project.slug)}
					<!-- First card is the listing's LCP candidate: eager + high priority. The rest stay lazy. -->
					<ProjectCard {project} {services} {serviceSvgContents} eager={i === 0} />
				{/each}
			</div>
		{/if}
	</ListingFrame>
</div>

<style>
	.project-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}

	@media (min-width: 1280px) {
		.project-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
