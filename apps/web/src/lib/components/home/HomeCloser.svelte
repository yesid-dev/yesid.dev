<script lang="ts">
	import { durationSec } from '@yesid/motion/tokens';
	import { onMount, untrack } from 'svelte';
	import { browser } from '$app/env';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import type { CloserContent, SiteMeta } from '#lib/types.ts';
	import { initScrollTriggerConfig, gsap } from '@yesid/motion/utils/gsap';
	import { isPrefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import HeroDotAnnotation from '#lib/components/shared/HeroDotAnnotation.svelte';
	import { getLettering } from '#lib/components/shared/annotation-lettering.ts';
	import { Button } from '@yesid/ui/button';
	import { ConstructionFloodlight, ConstructionGround } from '@yesid/ui/brand';
	import CloserTerminalBoard from './CloserTerminalBoard.svelte';

	const locale = getLocale();

	let {
		closer: closerContent,
		siteMeta,
	}: {
		closer: CloserContent;
		siteMeta: SiteMeta;
	} = $props();

	const ctaHref = $derived(localizeHref(closerContent.cta.href, locale));

	type BoardRow = {
		label: string;
		description: string;
		action: string;
		href: string;
		primary: boolean;
	};
	const rows = $derived(
		(
			[
				['contact', closerContent.rows.contact.href, true],
				['about', closerContent.rows.about.href, false],
				['read', closerContent.rows.read.href, false],
				['connect', siteMeta.links.github, true],
			] as const
		).map(([key, href, primary]) => ({
			label: resolveLocale(closerContent.rows[key].label, locale),
			description: resolveLocale(closerContent.rows[key].description, locale),
			action: resolveLocale(closerContent.rows[key].action, locale),
			href,
			primary,
		})) satisfies BoardRow[],
	);

	let sectionEl: HTMLElement | undefined = $state(undefined);
	let coreEl: HTMLElement;
	let noteEl: HTMLElement;
	let groundHost: HTMLElement;
	let noteDrop = $state(0);
	let note = $state(1);
	let viewportHeight = $state(0);
	const clamp = (value: number) => Math.min(1, Math.max(0, value));
	// The ending rises over the 100vh of scrolling that ends with the reveal, and writes
	// itself from the moment its rising top enters the viewport.
	const writeFrom = $derived(viewportHeight && (0.7 * viewportHeight) / (viewportHeight + noteDrop));
	const ink = $derived(clamp((note - writeFrom) / (1 - writeFrom)));
	const closingLabel = resolveLocale(untrack(() => closerContent.closingLabel), locale);
	const words = closingLabel.split(' ').map(getLettering);
	const wordWidth = Math.max(...words.map((word) => word.width));
	// Authored SVG origins preserve the former localized wordmarks' painted centers.
	const origin = { en: { x: 6.245, y: 23.587 }, fr: { x: 4.533, y: 20.236 }, es: { x: 9.127, y: 22.279 } }[locale];
	let strokeIndex = 0;
	const lettering = {
		...getLettering(closingLabel),
		width: wordWidth,
		tilt: -12,
		letters: words.flatMap((word, row) =>
			word.letters.map((letter) => ({
				...letter,
				x: letter.x + (wordWidth - word.width) / (2 * word.scale),
				y: row * 26,
				index: strokeIndex++,
			})),
		),
	};

	onMount(() => {
		if (!browser || !sectionEl) return;
		const fit = new ResizeObserver(() => {
			noteDrop = sectionEl!.offsetHeight - noteEl.offsetTop;
		});
		fit.observe(coreEl);
		fit.observe(noteEl);
		fit.observe(groundHost);
		// The reveal completes with the footer top at 70% of the viewport; the ending starts 100vh earlier.
		// Gate scroll tracking to the active window near the section and coalesce to rAF.
		let active = typeof IntersectionObserver === 'undefined';
		let raf = 0;
		const follow = () => {
			const vh = document.documentElement.clientHeight;
			if (vh !== viewportHeight) viewportHeight = vh;
			const next = clamp(1.7 - groundHost.getBoundingClientRect().bottom / vh);
			if (Math.abs(next - note) > 0.001 || next === 0 || next === 1) {
				note = next;
			}
		};
		const scheduleFollow = () => {
			if (!active || raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				follow();
			});
		};
		const onResize = () => {
			if (raf) cancelAnimationFrame(raf);
			raf = 0;
			follow();
		};
		let visibilityObserver: IntersectionObserver | undefined;
		if (typeof IntersectionObserver !== 'undefined') {
			visibilityObserver = new IntersectionObserver(
				(entries) => {
					active = entries.some((entry) => entry.isIntersecting);
					if (active) follow();
				},
				{ rootMargin: '120% 0px 20% 0px' },
			);
			visibilityObserver.observe(sectionEl);
		}
		follow();
		addEventListener('scroll', scheduleFollow, { passive: true });
		addEventListener('resize', onResize, { passive: true });
		initScrollTriggerConfig();
		const context = gsap.context(() => {
			if (isPrefersReducedMotion()) return;
			gsap
				.timeline({ scrollTrigger: { trigger: sectionEl, start: 'top 80%', once: true } })
				.from('[data-closer-board]', { opacity: 0, scale: 0.98, duration: durationSec('slower') })
				.from(
					'[data-closer-row]',
					{ opacity: 0, x: -10, stagger: 0.05, duration: durationSec('slow') },
					'-=0.3',
				);
		}, sectionEl);
		return () => {
			if (raf) cancelAnimationFrame(raf);
			visibilityObserver?.disconnect();
			context.revert();
			fit.disconnect();
			removeEventListener('scroll', scheduleFollow);
			removeEventListener('resize', onResize);
		};
	});
</script>

<!-- Terminus board and an authored note on the blueprint page. -->

<section
	bind:this={sectionEl}
	data-testid="closer-section"
	class="closer-section relative"
	style="--closer-note: {note}; --closer-note-drop: {noteDrop}px;"
>
	<div class="closer-core" bind:this={coreEl}>
		<div class="closer-note" bind:this={noteEl} role="img" aria-label={closingLabel}>
			<HeroDotAnnotation {lettering} width={wordWidth + 14} height={words.length > 1 ? 48 : 30} x={origin.x} y={origin.y} visible progress={ink} />
		</div>

		<!-- Content -->
		<div class="closer-content relative z-10">
			<!-- Terminal departure board -->
			<CloserTerminalBoard
				rows={rows}
				terminalTitle={resolveLocale(closerContent.terminal.title, locale)}
				cityLabel={resolveLocale(closerContent.terminal.city, locale)}
				encodingLabel={resolveLocale(closerContent.terminal.encoding, locale)}
				destinationsTemplate={resolveLocale(closerContent.terminal.destinationsLabel, locale)}
				promptLine={resolveLocale(closerContent.terminal.prompt, locale)}
			/>

			<!-- CTA -->
			<Button variant="conversion" size="cta" href={ctaHref} data-testid="closer-cta" class="closer-cta font-mono">
				{resolveLocale(closerContent.cta.label, locale)} <span class="closer-cta-arrow">-{'>'}</span>
			</Button>
		</div>
	</div>
	<div class="closer-ground" bind:this={groundHost}>
		<ConstructionGround lighting layout="around-fixture">
			{#snippet fixtures()}
				<div class="closer-floodlight-wrap" data-slot="closer-floodlight" aria-hidden="true">
					<div class="closer-beam"></div>
					<div class="closer-floodlight"><ConstructionFloodlight lit /></div>
				</div>
			{/snippet}
		</ConstructionGround>
	</div>
</section>

<style>
	/* Keep the section transparent so the page circuit grid shows through the terminal. */
	.closer-section {
		background: transparent;
		position: relative;
		overflow-y: clip;
		--construction-end-inset: calc(4% + clamp(160px, 18vw, 260px) + 1rem);
	}
	/* Match the conversion band's 4rem gap; the page owns the stacked heading gap.
	   ConstructionGround reserves --size-construction-ground (240px) directly below the CTA. */
	.closer-core {
		display: flex;
		align-items: flex-start;
		padding: 4rem var(--space-page-x) 0;
		position: relative;
	}
	@media (--desktop-max) {
		.closer-core {
			padding-block-start: 0;
		}
	}
	.closer-ground {
		position: relative;
		width: 100%;
		--construction-ground-headroom: 42dvh;
	}
	/* Scroll input arrives in steps. ConstructionGround eases the moving props;
	   ease the stationary lamp and beam so wheel notches and reversals stay smooth. */
	@media (prefers-reduced-motion: no-preference) {
		.closer-floodlight-wrap {
			transition: translate var(--duration-normal) var(--ease-out);
		}
		.closer-beam {
			transition: scale var(--duration-normal) var(--ease-out);
		}
	}
	/* From tablet width the props spread along the ground beside the ending. */
	@media (--tablet-min) {
		.closer-section :global(.around .floor) {
			position: absolute;
			inset-inline: clamp(16px, 4vw, 64px) var(--construction-end-inset);
			bottom: 0;
			display: flex;
			align-items: flex-end;
			justify-content: space-evenly;
			gap: clamp(6px, 1.6vw, 24px);
		}
		.closer-section :global(.around [data-construction-prop]) {
			position: relative;
			inset: auto;
			flex: 0 1 auto;
			min-width: 0;
		}
		.closer-section :global(.around [data-construction-prop='sign']) { order: 0; }
		.closer-section :global(.around [data-construction-prop='helmet']) { order: 1; }
		.closer-section :global(.around [data-construction-prop='barricade']) { order: 2; }
		.closer-section :global(.around [data-construction-prop='balise']) { order: 3; }
	}

	/* The breathing phase modulates the floor glow without moving content. */
	.closer-section::before {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: 28rem;
		contain: strict;
		pointer-events: none;
		background: radial-gradient(
			ellipse 80% 95% at 50% 100%,
			color-mix(in srgb, var(--glow) calc(2% + var(--breathing-phase, 0) * 3%), transparent),
			transparent 75%
		);
	}
	:global([data-theme="light"]) .closer-section::before {
		background: radial-gradient(
			ellipse 80% 95% at 50% 100%,
			color-mix(in srgb, var(--glow) calc(8% + var(--breathing-phase, 0) * 8%), transparent),
			transparent 75%
		);
	}

	/* Content area: wide, leaves room for the authored wordmark on the right */
	.closer-content {
		max-width: 78%;
		width: 100%;
		padding-inline-start: clamp(1rem, 4vw, 3rem);
	}

	/* Keep the former square wordmark slot; only its authored lettering changes. */
	.closer-note {
		position: absolute;
		right: 4%;
		bottom: calc(20% - 192px);
		width: clamp(160px, 18vw, 260px);
		max-width: 260px;
		aspect-ratio: 1;
		z-index: calc(var(--z-content) + 1);
		overflow: visible;
		/* Starts just below the ground and rises linearly over its scroll window. */
		will-change: translate;
		translate: 0 calc((1 - var(--closer-note, 1)) * var(--closer-note-drop, 0px));
	}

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

	:global(.closer-cta) {
		margin-block-end: 28px;
		letter-spacing: 0.5px;
	}
	.closer-cta-arrow {
		transition: transform var(--duration-normal);
	}
	:global(.closer-cta:hover) .closer-cta-arrow {
		transform: translateX(4px);
	}

	@media (--tablet-max) {
		.closer-core {
			flex-direction: column;
			align-items: stretch;
			padding: 0 var(--space-page-x) 0;
		}
		.closer-content {
			max-width: 100%;
			padding-inline-start: 0;
			order: 1;
		}
		.closer-note {
			position: relative;
			inset: auto;
			transform: none;
			width: clamp(140px, 40vw, 200px);
			max-width: none;
			order: 2;
			margin: 24px auto 0;
		}
		.closer-ground {
			--construction-ground-headroom: 35dvh;
		}
		.closer-floodlight-wrap {
			right: auto;
			left: 50%;
			transform: translateX(-50%);
			width: auto;
		}
		.closer-beam {
			display: block;
			width: clamp(280px, 80vw, 400px);
			height: 35dvh;
			clip-path: polygon(48.5% 100%, 51.5% 100%, 100% 0%, 0% 0%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.closer-note,
		.closer-floodlight-wrap { translate: none; }
		.closer-beam { scale: none; }
		.closer-note :global(svg) { visibility: visible; }
		.closer-note :global(path) { animation: none; stroke-dashoffset: 0; }
	}
</style>
