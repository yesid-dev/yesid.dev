<script lang="ts">
	import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import type { getLettering } from './annotation-lettering.ts';

	let { lettering, width, height, x, y, arrow = '', tip = '', visible, ready = false, progress }: {
		lettering: ReturnType<typeof getLettering>;
		width: number; height: number; x: number; y: number;
		arrow?: string; tip?: string; visible: boolean; ready?: boolean;
		/** Draws the letters in stroke order from 0 to 1 instead of on the clock. */
		progress?: number;
	} = $props();
	const letterStep = 0.055;
	const arrowDelaySec = $derived((lettering.letters.at(-1)?.index ?? 0) * letterStep + 0.14);
	const totalDrawMs = $derived(Math.ceil((arrowDelaySec + (arrow ? 0.38 : 0) + (tip ? 0.12 : 0) + 0.15) * 1000));
	let phase = $state<'hidden' | 'drawing' | 'drawn'>('hidden');
	const scrubbed = $derived(progress !== undefined);
	$effect(() => {
		if (!visible || !ready || scrubbed) { phase = 'hidden'; return; }
		if ($prefersReducedMotion) { phase = 'drawn'; return; }
		phase = 'hidden';
		// Wait one frame for collapse/measurement to commit, then draw smoothly with a settle fallback.
		let settleTimer: ReturnType<typeof setTimeout> | undefined;
		const frame = requestAnimationFrame(() => {
			phase = 'drawing';
			settleTimer = setTimeout(() => {
				if (phase === 'drawing') phase = 'drawn';
			}, totalDrawMs);
		});
		return () => {
			cancelAnimationFrame(frame);
			if (settleTimer !== undefined) clearTimeout(settleTimer);
		};
	});
</script>

<svg class="annotation" class:ready class:drawing={phase === 'drawing'} class:drawn={phase === 'drawn'}
	class:available={visible && ready} class:scrubbed
	class:concealed={!visible || (!scrubbed && (!ready || phase === 'hidden'))}
	style="--arrow-delay: {arrowDelaySec}s; --write: {progress ?? 1}; --count: {lettering.letters.length}"
	data-testid="hero-dot-annotation" viewBox="0 0 {width || 1} {height || 1}"
	aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
	stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
	onanimationend={(event) => { if (phase === 'drawing' && ((event.target as SVGElement).classList.contains('tip') || (!tip && (event.target as SVGElement).getAttribute('data-last') === 'true'))) phase = 'drawn'; }}>
	<g data-testid="hero-annotation-label" transform="translate({x} {y}) rotate({lettering.tilt}) scale({lettering.scale}) translate(0 -16)">
		<title>{lettering.label}</title>
		{#each lettering.letters as letter, i}
			<path class="letter" data-testid="hero-annotation-letter" d={letter.d}
				data-last={i === lettering.letters.length - 1}
				transform="translate({letter.x} {letter.y})" pathLength="1" style="--delay: {letter.index * letterStep}s; --i: {letter.index}" />
		{/each}
	</g>
	{#if arrow}<path class="arrow" data-testid="hero-annotation-arrow" d={arrow} pathLength="1" />{/if}
	{#if tip}<path class="tip" data-testid="hero-annotation-tip" d={tip} pathLength="1" />{/if}
</svg>

<style>
	.annotation { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; color: var(--primary); pointer-events: none; }
	.concealed { visibility: hidden; }
	path { stroke-dasharray: 1; stroke-dashoffset: 1; }
	.annotation:not(.scrubbed):not(.drawn) path { opacity: 0; }
	.ready.drawing .letter { animation: draw 0.18s ease-out var(--delay) both; }
	.ready.drawing .arrow { animation: draw 0.38s cubic-bezier(0.22, 1, 0.36, 1) var(--arrow-delay) both; }
	.ready.drawing .tip { animation: draw 0.12s ease-out calc(var(--arrow-delay) + 0.36s) both; }
	.drawn path { animation: none; stroke-dashoffset: 0; opacity: 1; }
	.scrubbed .letter { --ink: clamp(0, var(--write) * var(--count) - var(--i), 1); stroke-dashoffset: calc((1 - var(--ink)) * 1px); opacity: clamp(0, var(--ink) * 100, 1); }
	@keyframes draw {
		0% { stroke-dashoffset: 1; opacity: 0; }
		2% { stroke-dashoffset: 1; opacity: 1; }
		100% { stroke-dashoffset: 0; opacity: 1; }
	}
	@media (prefers-reduced-motion: reduce) {
		.available { visibility: visible; }
		.scrubbed .letter { --ink: 1; }
		.available path,
		.annotation.available:not(.scrubbed):not(.drawn) path { animation: none; stroke-dashoffset: 0; opacity: 1; }
		.ready.drawing .letter, .ready.drawing .arrow, .ready.drawing .tip { animation: none; stroke-dashoffset: 0; opacity: 1; }
	}
</style>
