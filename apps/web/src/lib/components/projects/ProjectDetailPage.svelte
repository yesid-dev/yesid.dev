<script lang="ts" module>
	import type { LocalizedString } from '#lib/types.ts';

	const FOR_DEVELOPERS_TITLE = 'for developers';

	/** True for a case study's "For developers" section, matched on its CMS title in English. */
	export function isForDevelopersSection(title: LocalizedString): boolean {
		return title.en.trim().toLowerCase() === FOR_DEVELOPERS_TITLE;
	}
</script>

<script lang="ts">
	import '#lib/styles/article-body.css';
	import { afterNavigate } from '$app/navigation';
	import type { BlockEditorDoc, Project, Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { siteLabels } from '#lib/content/site-labels.ts';
	import CtaBand from '#lib/components/shared/CtaBand.svelte';
	import { localeCopy } from '#lib/locales/index.ts';
	import {
		CollapsibleSection,
		SectionIcon,
		SectionsToggle,
		TocNav,
		useSectionJump,
		type TocEntry,
	} from '@yesid/ui/brand';
	import { ArticleHeader, DetailFrame, PageSection, PageSections } from '@yesid/ui/layout';
	import ManifestoCanvas from '#lib/components/shared/ManifestoCanvas.svelte';
	import { collectProjectGalleryImages } from '#lib/projects/project-images.ts';
	import { collectProjectVideos, youtubeLabels } from '#lib/utils/youtube.ts';
	import ProjectGlancePanel from './ProjectGlancePanel.svelte';
	import { pillStepsAside } from '#lib/components/shared/pill-steps-aside.svelte.ts';
	import MediaGallery from '#lib/components/media/MediaGallery.svelte';
	import MediaLightbox from '#lib/components/media/MediaLightbox.svelte';
	import { articleMediaLabels, setArticleMedia } from '#lib/media/article-media.svelte.ts';
	import ProjectImpactCard from './ProjectImpactCard.svelte';
	import ProjectProofLinks from './ProjectProofLinks.svelte';
	import ProjectOverviewCard from './ProjectOverviewCard.svelte';
	import BlockRenderer from '#lib/components/cms/BlockRenderer.svelte';
	import type { PreparedTables } from '#lib/components/cms/blocks/Table.svelte';
	import CodeBlock from '#lib/components/cms/blocks/CodeBlock.svelte';
	import type { ReadmeSegment } from '#lib/utils/code-fences.ts';
	import { registerDetailReadingPosition } from '#lib/state/locale-handoff.svelte.ts';

	const locale = getLocale();

	const tocHeading = resolveLocale(siteLabels.navChrome.shared.tocHeading, locale);
	const tocOpenAria = resolveLocale(siteLabels.navChrome.shared.tocMobileButton, locale);
	const tocCloseAria = resolveLocale(siteLabels.navChrome.shared.tocCloseAria, locale);
	const detailChrome = siteLabels.projectsChrome.detail;
	const readmeSectionTitle = resolveLocale(detailChrome.readmeSectionTitle, locale);
	const glanceStackTitle = resolveLocale(detailChrome.glance.stack, locale);
	const glanceServicesTitle = resolveLocale(detailChrome.glance.services, locale);

	let {
		project,
		services,
		serviceSvgContents,
		readme,
		readmeToc,
		codeHighlights,
		preparedTables,
	}: {
		project: Project;
		services: Service[];
		serviceSvgContents: Record<string, string>;
		readme?: ReadmeSegment[];
		/** Server-extracted README TOC headings. */
		readmeToc?: readonly TocEntry[];
		/** block.id -> server-highlighted HTML ($lib/server/code-highlights). */
		codeHighlights?: Readonly<Record<string, string>>;
		/** block.id -> server-sanitized table rows. */
		preparedTables?: PreparedTables;
	} = $props();

	const backToListingLabel =
		resolveLocale(siteLabels.ui.backToProjects, locale) ||
		resolveLocale(detailChrome.backToListingLabel, locale);

	let activeHeadingId = $state('');

	type SectionView = {
		originalIndex: number;
		title: string;
		doc: BlockEditorDoc;
		isImageGallery: boolean;
		forDevelopers: boolean;
		summary: string;
	};

	function isImageGalleryDoc(doc: BlockEditorDoc): boolean {
		// An explicit layout or theme-pair choice asks for inline rendering, so the
		// section stays in the article (its images still feed the central gallery).
		return (
			doc.blocks.length > 0 &&
			doc.blocks.every(
				(block) => block.type === 'image' && !block.data.layout && !block.data.showBothThemes,
			)
		);
	}

	function articleTocEntry(section: SectionView, articleIndex: number): TocEntry {
		return {
			id: `section-${articleIndex}`,
			title: section.title,
			level: 2,
			badge: { kind: 'number', value: articleIndex + 1 },
			children: [],
		};
	}

	function galleryTocEntry(video = false): TocEntry {
		return {
			id: video ? 'project-videos' : galleryAnchor,
			title: video ? youtubeLabels[locale].gallery : galleryTitle,
			level: 2,
			badge: { kind: 'icon', name: 'image' },
			rail: true,
			children: [],
		};
	}

	function glanceTocEntries(): TocEntry[] {
		const entries: TocEntry[] = [];
		if (project.stack.length > 0) {
			entries.push({
				id: 'glance-stack',
				title: glanceStackTitle,
				level: 2,
				badge: { kind: 'icon', name: 'layers' },
				rail: true,
				children: [],
			});
		}
		if (services.length > 0) {
			entries.push({
				id: 'glance-services',
				title: glanceServicesTitle,
				level: 2,
				badge: { kind: 'icon', name: 'grid' },
				rail: true,
				children: [],
			});
		}
		return entries;
	}

	const sectionViews = $derived.by((): SectionView[] =>
		project.sections.map((section, originalIndex) => {
			const doc = resolveLocale(section.content, locale);
			return {
				originalIndex,
				title: resolveLocale(section.title, locale),
				doc,
				isImageGallery: isImageGalleryDoc(doc),
				forDevelopers: isForDevelopersSection(section.title),
				summary: section.summary ? resolveLocale(section.summary, locale) : '',
			};
		}),
	);
	const imageGallerySections = $derived(sectionViews.filter((section) => section.isImageGallery));
	const articleSections = $derived(sectionViews.filter((section) => !section.isImageGallery));
	const gallerySource = $derived(imageGallerySections[0]);
	const galleryTitle = articleMediaLabels[locale].images;
	const galleryAnchor = $derived(
		gallerySource ? `project-gallery-${gallerySource.originalIndex}` : 'project-gallery',
	);
	const galleryDoc = $derived({
		...resolveLocale(project.description, locale),
		blocks: collectProjectGalleryImages([
			resolveLocale(project.description, locale),
			...sectionViews.map((section) => section.doc),
		]),
	});
	const galleryVideos = $derived(
		collectProjectVideos([
			resolveLocale(project.description, locale),
			...sectionViews.map((section) => section.doc),
		]),
	);
	const hasGallery = $derived(galleryDoc.blocks.length > 0 || galleryVideos.length > 0);
	const media = setArticleMedia(
		() => galleryDoc.blocks,
		() => galleryVideos,
	);
	const hasImpact = $derived((project.impactMetrics?.length ?? 0) > 0);
	const readmeTocEntry = $derived.by((): TocEntry | null => {
		if (!readme?.length) return null;
		return {
			id: `section-${articleSections.length}`,
			title: 'README',
			level: 2,
			badge: { kind: 'icon', name: 'github' },
			children: [...(readmeToc ?? [])],
		};
	});

	const tocEntries = $derived.by((): TocEntry[] => {
		const entries: TocEntry[] = [];

		for (let i = 0; i < articleSections.length; i++) {
			entries.push(articleTocEntry(articleSections[i], i));
		}

		if (readmeTocEntry) entries.push(readmeTocEntry);

		entries.push(...glanceTocEntries());
		if (galleryDoc.blocks.length > 0) entries.push(galleryTocEntry());
		if (galleryVideos.length > 0) entries.push(galleryTocEntry(true));

		return entries;
	});

	const readmeParts = $derived.by(() => {
		let idx = 0;
		// Count all heading levels for stable IDs, but expose visible permalinks only on h2-h4.
		return (readme ?? []).map((part) =>
			'html' in part
				? {
						html: part.html.replace(
							/<(h[1-6])([^>]*)>([\s\S]*?)<\/\1>/gi,
							(_match, tag, attrs, inner) => {
								const id = `readme-h-${idx++}`;
								const anchor = /^h[234]$/i.test(tag)
									? `<a class="heading-anchor" href="#${id}" aria-labelledby="${id}">#</a>`
									: '';
								return `<${tag}${attrs} id="${id}">${inner}${anchor}</${tag}>`;
							},
						),
					}
				: part,
		);
	});

	const navigation = useSectionJump(afterNavigate);

	// The phone contents pill steps aside once the closing band reaches it, so it never covers
	// "Get in touch" or a focused link (WCAG 2.4.11).
	const pill = pillStepsAside('[data-pill-aside-start]');
	const pillLabels = $derived(
		pill.aside ? {} : { openAria: tocOpenAria, closeAria: tocCloseAria },
	);

	registerDetailReadingPosition('.sections-column [data-section-index]', navigation);
</script>

{#snippet galleryCard(anchored: boolean)}
	{#if galleryDoc.blocks.length > 0}
		<CollapsibleSection title={galleryTitle} anchor={anchored ? galleryAnchor : undefined} open={true}>
			{#snippet icon()}<SectionIcon name="image" class="h-4 w-4 shrink-0 text-primary" />{/snippet}
			<MediaGallery kind="image" />
		</CollapsibleSection>
	{/if}
	{#if galleryVideos.length > 0}
		<CollapsibleSection
			title={youtubeLabels[locale].gallery}
			anchor={anchored ? 'project-videos' : undefined}
			open={true}
		>
			{#snippet icon()}<SectionIcon name="image" class="h-4 w-4 shrink-0 text-primary" />{/snippet}
			<MediaGallery kind="video" />
		</CollapsibleSection>
	{/if}
{/snippet}

{#snippet after()}
	<div class="lg:hidden px-[var(--space-page-x)] pb-8">
		<ProjectGlancePanel
			{project}
			{services}
			{serviceSvgContents}
			mobile
			{codeHighlights}
			{preparedTables}
		/>
		{#if hasGallery}
			<div class="mobile-gallery-stack" data-testid="project-image-gallery-mobile">
				{@render galleryCard(true)}
			</div>
		{/if}
	</div>
{/snippet}

<div style="padding-top: var(--chrome-offset);">
	{#snippet right()}
		<div class="glance-column">
			<ProjectGlancePanel
				{project}
				{services}
				{serviceSvgContents}
				{codeHighlights}
				{preparedTables}
			/>
		</div>
	{/snippet}

	<PageSections divider="hand-drawn">
		<PageSection>
			<DetailFrame
				data-testid="project-detail-page"
				class="reading-detail"
				rule="none"
				measure="story"
				{right}
				{after}
				railScroll
				bind:activeId={activeHeadingId}
				toc={{
					entries: tocEntries,
					pillEntries: tocEntries,
					...pillLabels,
					counter: false,
					navigation,
					selector: '[id^="readme-h-"]',
					landFragments: true,
				}}
			>
				{#snippet header()}
					<ArticleHeader
						title={resolveLocale(project.title, locale)}
						backHref={localizeHref('/projects', locale)}
						backLabel={backToListingLabel}
						accent="var(--primary)"
						testId="project-detail-header"
					>
						{#snippet canvas(containerEl)}
							<ManifestoCanvas {containerEl} />
						{/snippet}
						{#snippet decorations()}
							<div
								class="absolute bottom-[55px] right-[45px] hidden lg:block"
								data-testid="project-header-crosshair"
							>
								<svg
									width="44"
									height="44"
									viewBox="0 0 44 44"
									fill="none"
									stroke="var(--primary)"
									stroke-width="0.8"
								>
									<circle cx="22" cy="22" r="16" />
									<line x1="22" y1="0" x2="22" y2="44" />
									<line x1="0" y1="22" x2="44" y2="22" />
								</svg>
							</div>
						{/snippet}
						{#snippet actions()}
							<ProjectProofLinks {project} />
						{/snippet}
						{#snippet controls()}
							<SectionsToggle copy={localeCopy[locale].sections} activeEffect="none" />
						{/snippet}
					</ArticleHeader>
				{/snippet}

				{#snippet left()}
					<div class="toc-column">
						<TocNav
							entries={tocEntries}
							activeId={activeHeadingId}
							{navigation}
							heading={tocHeading}
							counter={false}
						/>
						{#if hasImpact}
							<div class="toc-impact-stack" data-ripple-exempt>
								<ProjectImpactCard {project} />
							</div>
						{/if}
						{#if hasGallery}
							<div class="toc-gallery-stack" data-testid="project-image-gallery-rail">
								{@render galleryCard(false)}
							</div>
						{/if}
					</div>
				{/snippet}

				<div class="sections-column" data-ripple-exempt>
					<div class="section-block lg:hidden" data-testid="project-overview-mobile">
						<ProjectOverviewCard {project} {codeHighlights} {preparedTables} />
					</div>

					{#each articleSections as section, index}
						{#snippet sectionSummary()}
							<p data-testid="project-section-summary">{section.summary}</p>
						{/snippet}
						<div class="section-block" id={`section-${index}`} data-section-index={index}>
							<CollapsibleSection
								title={section.title}
								{index}
								open={index === 0}
								firstVisitClosed={section.forDevelopers}
								summary={section.forDevelopers && section.summary ? sectionSummary : undefined}
							>
								<div class="article-body section-body">
									<BlockRenderer doc={section.doc} {codeHighlights} {preparedTables} />
								</div>
							</CollapsibleSection>
						</div>
					{/each}

					{#if readme?.length}
						<div class="section-block" data-section-index={articleSections.length}>
							<CollapsibleSection title={readmeSectionTitle} open={true}>
								{#snippet icon()}
									<SectionIcon name="github" class="h-5 w-5 shrink-0 text-primary" />
								{/snippet}
								<div class="article-body prose-dark section-body">
									{#each readmeParts as part, i (i)}
										{#if 'html' in part}
											{@html part.html}
										{:else}
											<CodeBlock data={{ code: part.fence }} highlightedHtml={part.highlighted} />
										{/if}
									{/each}
								</div>
							</CollapsibleSection>
						</div>
					{/if}
				</div>
			</DetailFrame>
		</PageSection>

		<PageSection data-testid="project-cta" data-pill-aside-start>
			<CtaBand testidPrefix="project-cta-band" />
		</PageSection>
	</PageSections>
</div>

<MediaLightbox {media} />

<style>
	/* Section blocks match the side-column card spacing (1rem). */
	.section-block {
		margin-bottom: 1rem;
	}

	.sections-column {
		position: relative;
	}

	.toc-column {
		padding-bottom: 1rem;
	}

	/* On very wide screens each panel keeps a comfortable width, held at its own outer edge. */
	@media (--desktop-min) {
		.toc-column,
		.glance-column {
			max-width: var(--size-detail-rail-max);
		}

		.glance-column {
			margin-inline-start: auto;
		}
	}

	.toc-gallery-stack {
		margin-top: 1rem;
	}

	.toc-gallery-stack,
	.mobile-gallery-stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.toc-impact-stack {
		margin-top: 1rem;
	}

	.mobile-gallery-stack {
		margin-bottom: 1rem;
	}
</style>
