<!-- Decorative hover/tap morph surface; hover ignores touch so taps retain their toggle state.
     Under reduced motion the drawing stands still: no draw-in, no morph. -->
<script lang="ts">
	import { cn } from '@yesid/ui/cn';
	import { CornerMarks } from '@yesid/ui/brand';
	import { pointerHover } from '#lib/motion/actions/pointerHover.ts';
	import SvgIcon from '#lib/components/brand/SvgIcon.svelte';
	import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import { untrack } from 'svelte';

	export interface ServiceSvgPanelProps {
		/** Raw SVG content string */
		svgContent: string;
		/** "panel" = sized side panel, "banner" = full-width strip */
		variant?: 'panel' | 'banner';
		class?: string;
		[key: string]: unknown;
	}

	let {
		svgContent,
		variant = 'panel',
		class: className = '',
		...rest
	}: ServiceSvgPanelProps = $props();

	// Single morph switch: hover sets/clears it (mouse/pen only), tap toggles.
	let panelMorphed = $state(false);

	// A motion-preference change starts the drawing afresh: no tap carried over.
	$effect(() => {
		void $prefersReducedMotion;
		untrack(() => (panelMorphed = false));
	});
</script>

{#if svgContent}
	<button
		type="button"
		class={cn('svg-panel', variant === 'banner' && 'svg-panel--banner', className)}
		data-testid="service-svg-panel"
		use:pointerHover={(hovering) => (panelMorphed = hovering)}
		onclick={() => (panelMorphed = !panelMorphed)}
		aria-hidden="true"
		tabindex="-1"
		{...rest}
	>
		<CornerMarks size="sm" />
		<!-- pointer-events-none: the panel owns hover/tap so the morph fires across the whole tile. -->
		<div class="svg-art pointer-events-none">
			<!-- Remounted when motion preference changes so destroy hooks cancel active animations. -->
			{#key $prefersReducedMotion}
				<SvgIcon
					{svgContent}
					trigger="scroll"
					size={variant === 'banner'
						? 'var(--service-svg-size, 120px)'
						: 'var(--service-svg-size, min(224px, 100%))'}
					hovered={panelMorphed}
					still={$prefersReducedMotion}
				/>
			{/key}
		</div>
	</button>
{/if}

<style>
	.svg-panel {
		position: relative;
		border-radius: var(--radius-lg);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem;
		overflow: hidden;
		border: none;
		background: transparent;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}

	/* Remap amber linework locally to line-amber so service art remains visible on light paper. */
	.svg-art {
		--accent: var(--line-amber);
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}

	/* Desktop/tablet: sized panel */
	.svg-panel:not(.svg-panel--banner) {
		width: clamp(180px, 20vw, 280px);
		aspect-ratio: 5 / 6;
	}

	/* Full-width strip variant */
	.svg-panel--banner {
		width: 100%;
		padding: 1.5rem;
	}
</style>
