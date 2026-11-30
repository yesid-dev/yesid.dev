<script lang="ts">
	import { ConstructionFloodlight } from '@yesid/ui/brand';
</script>

<div class="closer-floodlight-wrap" data-slot="closer-floodlight" aria-hidden="true">
		<div class="closer-beam"></div>
	<div class="closer-floodlight"><ConstructionFloodlight lit /></div>
</div>

<style>
	/* Match the ending slot so the beam stays centered on its painted wordmark. */
	.closer-floodlight-wrap {
		--closer-lamp: clamp(0, var(--ground-progress, 1) / 0.2, 1);
		--closer-beam: clamp(0, (var(--ground-progress, 1) - 0.1) / 0.2, 1);
		position: absolute;
		bottom: 0;
		right: 4%;
		width: clamp(160px, 18vw, 260px);
		display: flex;
		justify-content: center;
		pointer-events: none;
		z-index: calc(var(--z-content) + 3);
		line-height: 0;
		overflow: visible;
		will-change: translate;
		translate: 0 calc((1 - var(--closer-lamp)) * 100%);
	}
	.closer-floodlight {
		width: clamp(40px, 5vw, 64px);
		height: auto;
		display: block;
	}

	.closer-beam {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		bottom: 100%;
		width: clamp(400px, 45vw, 650px);
		height: 42dvh;
		/* Narrow base matches the lens; the wide top covers the ending. */
		clip-path: polygon(49% 100%, 51% 100%, 100% 0%, 0% 0%);
		background: linear-gradient(
			to top,
			color-mix(in srgb, var(--accent) 8%, transparent) 0%,
			color-mix(in srgb, var(--accent) 4%, transparent) 35%,
			color-mix(in srgb, var(--accent) 1.5%, transparent) 65%,
			transparent 100%
		);
		-webkit-mask-image: linear-gradient(to right, transparent 0%, #000 16%, #000 84%, transparent 100%);
		mask-image: linear-gradient(to right, transparent 0%, #000 16%, #000 84%, transparent 100%);
		pointer-events: none;
		transform-origin: bottom;
		will-change: transform, scale;
		scale: 1 var(--closer-beam, 1);
	}
	:global([data-theme='light']) .closer-beam {
		background: linear-gradient(
			to top,
			color-mix(in srgb, var(--accent) 20%, transparent) 0%,
			color-mix(in srgb, var(--accent) 11%, transparent) 35%,
			color-mix(in srgb, var(--accent) 4%, transparent) 65%,
			transparent 100%
		);
	}

	@media (--tablet-max) {
		.closer-floodlight-wrap {
			position: absolute;
			bottom: 0;
			right: auto;
			left: 50%;
			transform: translateX(-50%);
			width: auto;
			z-index: calc(var(--z-content) + 3);
		}

		.closer-beam {
			display: block;
			width: clamp(280px, 80vw, 400px);
			height: 35dvh;
			clip-path: polygon(48.5% 100%, 51.5% 100%, 100% 0%, 0% 0%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.closer-floodlight-wrap { translate: none; }
		.closer-beam { scale: none; }
	}
</style>
