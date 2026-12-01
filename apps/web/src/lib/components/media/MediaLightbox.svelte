<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { stripHtml } from '@repo/shared/utils/text';
	import { theme } from '@yesid/ui/state';
	import { Button } from '@yesid/ui/button';
	import { SliderButton } from '@yesid/ui/brand';
	import { Separator } from '@yesid/ui/separator';
	import { Dialog as DialogPrimitive } from 'bits-ui';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { youtubeLabels } from '#lib/utils/youtube.ts';
	import { articleMediaLabels, type ArticleMedia } from '#lib/media/article-media.svelte.ts';
	import YouTubeVideoPlayer from '#lib/components/cms/blocks/YouTubeVideo.svelte';
	import { galleryImageSource } from './media-source.ts';

	let { media }: { media: ArticleMedia } = $props();
	const locale = getLocale();
	const labels = articleMediaLabels[locale];
	const videoLabels = youtubeLabels[locale];
	let closeButton = $state<HTMLButtonElement | null>(null);
	let touchStart: { x: number; y: number } | null = null;
	const activeImage = $derived(media.selection?.kind === 'image' ? media.images[media.index] : null);
	const activeVideo = $derived(media.selection?.kind === 'video' ? media.videos[media.index] : null);
	const activeDiagram = $derived(media.selection?.kind === 'diagram' ? media.selection : null);
	const activeCaption = $derived(
		activeImage
			? `${stripHtml(activeImage.data.caption)}${activeImage.captureTheme ? ` (${labels[activeImage.captureTheme]})` : ''}`
			: activeDiagram?.label || activeVideo?.caption || videoLabels.title,
	);
	const closeLabel = $derived(
		activeVideo ? videoLabels.close : resolveLocale(sitePageLabels.a11y.projectImageClose, locale),
	);
	const activeSource = $derived(
		activeImage ? galleryImageSource(activeImage, theme.current, 'hero-1200') : undefined,
	);
	const LIGHTBOX_SIZES = 'min(96vw, 1440px)';

	function closeImage(event?: Event) { event?.stopPropagation(); media.close(); }
	function navigateKey(event: KeyboardEvent) {
		if (!media.selection || event.altKey || event.ctrlKey || event.metaKey) return;
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			event.stopPropagation();
			media.move(event.key === 'ArrowLeft' ? -1 : 1);
		}
	}
	function startSwipe(event: TouchEvent) {
		const touch = event.touches.length === 1 ? event.touches[0] : undefined;
		touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
	}
	function endSwipe(event: TouchEvent) {
		const touch = event.changedTouches[0];
		if (touchStart && touch) {
			const dx = touch.clientX - touchStart.x;
			const dy = touch.clientY - touchStart.y;
			if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) media.move(dx < 0 ? 1 : -1);
		}
		touchStart = null;
	}
</script>
<svelte:window onkeydown={navigateKey} />
<DialogPrimitive.Root open={media.selection !== null} onOpenChange={(open) => { if (!open) closeImage(); }}>
	<DialogPrimitive.Portal>
	{#if media.selection}
		<div
			class="project-image-gallery__lightbox"
			data-testid="project-image-gallery-lightbox"
		>
			<DialogPrimitive.Overlay>
				{#snippet child({ props })}
					<button
						{...props}
						type="button"
						class="project-image-gallery__backdrop"
						aria-label={closeLabel}
						tabindex="-1"
						data-testid="project-image-gallery-backdrop"
						onclick={closeImage}
					></button>
				{/snippet}
			</DialogPrimitive.Overlay>
			<DialogPrimitive.Content
				aria-label={activeCaption}
				onOpenAutoFocus={(event) => { event.preventDefault(); closeButton?.focus({ preventScroll: true }); }}
				onCloseAutoFocus={media.restoreOpener}
			>
				{#snippet child({ props })}
					<div {...props} class="project-image-gallery__lightbox-panel" data-card-interactive ontouchstart={startSwipe} ontouchend={endSwipe} ontouchcancel={() => { touchStart = null; }}>
						<Button
							variant="outline"
							size="icon-tap"
							class="project-image-gallery__close"
							aria-label={closeLabel}
							bind:ref={closeButton}
							onclick={closeImage}
						>
							<X aria-hidden="true" />
						</Button>
						{#if media.selection?.kind !== 'diagram'}
							<div class="article-media-navigation" data-card-interactive>
								<SliderButton direction="previous" aria-label={labels.previous} disabled={media.count <= 1 || (media.selection?.kind === 'video' && media.index === 0)} onclick={() => media.move(-1)} />
								<span role="status" aria-label={labels.position}>{media.index + 1} / {media.count}</span>
								<SliderButton direction="next" aria-label={labels.next} disabled={media.count <= 1 || (media.selection?.kind === 'video' && media.index === media.count - 1)} onclick={() => media.move(1)} />
							</div>
						{/if}
						{#if activeDiagram}
							<div class="article-media-diagram" data-testid="article-media-diagram">{@html activeDiagram.svg}</div>
						{:else if activeImage}
						<div class="article-media-stage">
						<img
							src={activeSource?.src}
							srcset={activeSource?.srcset}
							sizes={LIGHTBOX_SIZES}
							width={activeSource?.width}
							height={activeSource?.height}
							alt={activeCaption}
							decoding="async"
							data-testid="project-image-gallery-lightbox-image"
						/>
						</div>
						{#if activeImage.data.caption || activeImage.captureTheme}
							<Separator variant="hand-drawn" data-testid="content-divider" />
							<p class="project-image-gallery__lightbox-caption">{#if activeImage.captureTheme}<span>{labels[activeImage.captureTheme]}:</span>{' '}{/if}{@html activeImage.data.caption}</p>
						{/if}
						{:else if activeVideo}
							<div class="article-media-stage">{#key activeVideo.id}<YouTubeVideoPlayer video={activeVideo} active />{/key}</div>
							{#if activeVideo.caption}
								<Separator variant="hand-drawn" data-testid="content-divider" />
								<p class="project-image-gallery__lightbox-caption">{activeVideo.caption}</p>
							{/if}
						{/if}
					</div>
				{/snippet}
			</DialogPrimitive.Content>
		</div>
	{/if}
	</DialogPrimitive.Portal>
</DialogPrimitive.Root>

<style>
	.project-image-gallery__lightbox {
		--project-image-gallery-mat: #050505;
		position: fixed;
		inset: 0;
		z-index: var(--z-overlay);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		padding: max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right))
			max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
		background: color-mix(in srgb, var(--background) 86%, black);
	}

	:global([data-theme="light"]) .project-image-gallery__lightbox,
	:global(.theme-light) .project-image-gallery__lightbox { --project-image-gallery-mat: #fff; }

	.project-image-gallery__backdrop {
		position: absolute;
		inset: 0;
		border: 0;
		background: transparent;
		cursor: zoom-out;
	}

	.project-image-gallery__lightbox-panel {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		width: min(96vw, 1440px);
		max-width: 100%;
		height: 90dvh;
		border: 3px solid var(--border-brand-active);
		border-radius: var(--radius-md);
		background: var(--surface-2);
		box-shadow: var(--shadow-section), inset 0 1px 0 var(--edge-highlight),
			0 24px 80px color-mix(in srgb, black 45%, transparent);
		overflow: hidden;
		cursor: default;
	}

	/* The panel keeps one height per viewport, so the controls never move between items;
	   each item is letterboxed inside the stage instead. */
	.article-media-stage {
		flex: 1 1 0;
		min-height: 0;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: center;
		overflow: hidden;
		container-type: size;
		background: var(--project-image-gallery-mat);
	}

	.article-media-stage img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.article-media-stage :global(.youtube-video) {
		width: min(100%, 100cqh * 16 / 9);
	}

	.project-image-gallery__lightbox-caption {
		margin: 0;
		flex-shrink: 0;
		max-height: 40dvh;
		overflow-y: auto;
		padding: 0.85rem 1rem 1rem;
		color: color-mix(in srgb, var(--foreground) 70%, transparent);
	}

	:global(.project-image-gallery__close) {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
		z-index: 1;
		border-color: color-mix(in srgb, var(--primary) 42%, transparent);
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--surface-2) 90%, transparent);
	}

	.article-media-navigation { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: 0.5rem 3.75rem; flex-shrink: 0; }
	/* Centered both ways; auto margins still scroll from the top when the diagram is taller. */
	.article-media-diagram { display: flex; flex: 1 1 0; min-height: 0; padding: 3.75rem 1rem; overflow: auto; }
	.article-media-diagram :global(svg) { display: block; width: 100%; max-width: none !important; height: auto; margin: auto; }
</style>
