<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import type { ManifestoContent } from '#lib/types.ts';
	import { createCrescendoScrub } from '#lib/motion/scrubs/createCrescendoScrub.ts';
	import { boop } from '@yesid/motion/actions';
	import ManifestoCanvas from '#lib/components/shared/ManifestoCanvas.svelte';

	const locale = getLocale();
	let { manifesto: manifestoContent }: { manifesto: ManifestoContent } = $props();

	const statementLine1 = $derived(resolveLocale(manifestoContent.statement.line1, locale));
	const statementLineHuge = $derived(resolveLocale(manifestoContent.statement.lineHuge, locale));
	const statementLine3Part1 = $derived(resolveLocale(manifestoContent.statement.line3Part1, locale));
	const statementLine3Highlight = $derived(
		resolveLocale(manifestoContent.statement.line3Highlight, locale),
	);
	const statementLine3Part2 = $derived(resolveLocale(manifestoContent.statement.line3Part2, locale));

	const terminalUser = $derived(resolveLocale(manifestoContent.terminal.user, locale));
	const terminalCommand = $derived(resolveLocale(manifestoContent.terminal.command, locale));

	const pills = $derived(
		manifestoContent.pills.map((p) => ({
			label: resolveLocale(p.label, locale),
			href: localizeHref(`/services/${p.serviceId}`, locale),
		})),
	);

	const edgeLeft = $derived({
		sectionNumber: resolveLocale(manifestoContent.edgeLeft.sectionNumber, locale),
		sectionName: resolveLocale(manifestoContent.edgeLeft.sectionName, locale),
		location: resolveLocale(manifestoContent.edgeLeft.location, locale),
	});

	const edgeRight = $derived({
		lat: resolveLocale(manifestoContent.edgeRight.lat, locale),
		lng: resolveLocale(manifestoContent.edgeRight.lng, locale),
		src: resolveLocale(manifestoContent.edgeRight.src, locale),
		via: resolveLocale(manifestoContent.edgeRight.via, locale),
		dst: resolveLocale(manifestoContent.edgeRight.dst, locale),
		node: resolveLocale(manifestoContent.edgeRight.node, locale),
	});

	// Existing CMS readouts contain a field prefix and an optional province suffix.
	const place = (value: string) => value.replace(/^\S+\s+/, '').split(',')[0].trim();
	const compactRoute = $derived(
		[edgeRight.src, edgeRight.via, edgeRight.dst, edgeRight.node].map(place).join(' · '),
	);

	const edgeBottom = $derived({
		connected: resolveLocale(manifestoContent.edgeBottom.connected, locale),
		line: resolveLocale(manifestoContent.edgeBottom.line, locale),
		url: resolveLocale(manifestoContent.edgeBottom.url, locale),
		version: resolveLocale(manifestoContent.edgeBottom.version, locale),
		scrollHint: resolveLocale(manifestoContent.edgeBottom.scrollHint, locale),
	});

	const transit = $derived({
		platformBadge: resolveLocale(manifestoContent.transit.platformBadge, locale),
		directionBadge: resolveLocale(manifestoContent.transit.directionBadge, locale),
	});

	const ticks = $derived(manifestoContent.ticks);

	const hiddenLines = $derived(
		manifestoContent.hiddenTransitLines.map((l) => ({
			name: resolveLocale(l.name, locale),
			color: l.color,
		})),
	);

	let sectionEl = $state<HTMLElement>(undefined!);
	let statementEl = $state<HTMLElement>(undefined!);

	onMount(() => {
		let destroyCrescendo: (() => void) | undefined;
		if (browser && sectionEl && statementEl) {
			destroyCrescendo = createCrescendoScrub(statementEl, {
				section: sectionEl,
				minScale: 0.85,
				maxScale: 1.0,
			});
		}

		return () => {
			destroyCrescendo?.();
		};
	});
</script>

<section
	data-testid="manifesto-section"
	bind:this={sectionEl}
	class="manifesto"
>
	<div class="manifesto__circuit-grid"></div>

	<ManifestoCanvas containerEl={sectionEl} />

	<div data-testid="manifesto-edge-bottom" class="manifesto__edge-bottom" aria-hidden="true" data-decorative-edge>
		<span>{edgeBottom.connected}</span>
		<span class="manifesto__separator"></span>
		<span>{edgeBottom.line}</span>
		<span class="manifesto__separator"></span>
		<span>{edgeBottom.url}</span>
		<span class="manifesto__separator"></span>
		<span>{edgeBottom.version}</span>
		<span class="manifesto__separator"></span>
		<span>{edgeBottom.scrollHint}</span>
	</div>

	<div class="manifesto__stripe manifesto__stripe--tl"></div>
	<div class="manifesto__stripe manifesto__stripe--br"></div>
	<div class="manifesto__stripe manifesto__stripe--tr"></div>
	<div class="manifesto__stripe manifesto__stripe--bl"></div>

	<div class="manifesto__beck-line manifesto__beck-h" style="top:120px;left:0;width:160px;"></div>
	<div class="manifesto__beck-line manifesto__beck-d45" style="top:120px;left:160px;width:80px;"></div>
	<div class="manifesto__beck-line manifesto__beck-h" style="top:64px;left:217px;width:100px;opacity:0.04;"></div>
	<div class="manifesto__beck-line manifesto__beck-v" style="right:120px;top:0;height:200px;"></div>
	<div class="manifesto__beck-line manifesto__beck-d135" style="top:200px;right:120px;width:70px;"></div>
	<div class="manifesto__beck-line manifesto__beck-h" style="bottom:160px;right:0;width:180px;"></div>
	<div class="manifesto__beck-line manifesto__beck-d45" style="bottom:160px;right:180px;width:60px;"></div>
	<div class="manifesto__beck-line manifesto__beck-v" style="left:160px;bottom:0;height:180px;"></div>
	<div class="manifesto__beck-line manifesto__beck-d45" style="bottom:180px;left:160px;width:70px;"></div>

	{#each hiddenLines as line, i}
		<div
			class="manifesto__roundel manifesto__roundel--transit manifesto__roundel--t{i}"
			aria-hidden="true" data-decorative-edge
			style="--line-color: {line.color}; --line-color-border: {line.color}40; --line-color-bg: {line.color}1A; --line-color-text: {line.color};"
		>
			<span class="manifesto__roundel-dot"></span>
			<span class="manifesto__roundel-name">{line.name}</span>
		</div>
	{/each}

	<div data-testid="manifesto-edge-left" class="manifesto__edge-left" aria-hidden="true" data-decorative-edge>
		<span class="manifesto__readout">{edgeLeft.sectionNumber}</span>
		<span class="manifesto__spacer-active"></span>
		<span class="manifesto__readout">{edgeLeft.sectionName}</span>
		<span class="manifesto__spacer-inactive"></span>
		<span class="manifesto__spacer-inactive"></span>
		<span class="manifesto__readout">{edgeLeft.location}</span>
	</div>

	<div data-testid="manifesto-edge-top" class="manifesto__edge-top" aria-hidden="true" data-decorative-edge>
		{#each ticks as tick}
			<div class="manifesto__tick">
				<div class="manifesto__tick-line"></div>
				<span class="manifesto__tick-label">{tick}</span>
			</div>
		{/each}
	</div>

	<div class="manifesto__chevrons manifesto__chevrons--right">
		<div class="manifesto__chevron"></div>
		<div class="manifesto__chevron"></div>
		<div class="manifesto__chevron"></div>
	</div>
	<div class="manifesto__chevrons manifesto__chevrons--down">
		<div class="manifesto__chevron"></div>
		<div class="manifesto__chevron"></div>
		<div class="manifesto__chevron"></div>
	</div>

	<div data-testid="manifesto-platform-badge" class="manifesto__badge manifesto__badge--platform" aria-hidden="true">{transit.platformBadge}</div>
	<div data-testid="manifesto-direction-badge" class="manifesto__badge manifesto__badge--direction" aria-hidden="true">{transit.directionBadge}</div>

	<div class="manifesto__content">
		<div data-testid="manifesto-prompt" class="manifesto__prompt" aria-hidden="true">
			<span class="manifesto__prompt-cmd">{terminalUser}</span>
			<span class="manifesto__prompt-text">{terminalCommand}</span>
		</div>

		<div data-testid="manifesto-text" bind:this={statementEl} class="manifesto__statement">
			<div class="manifesto__line-small">{statementLine1}</div>
			<div data-testid="manifesto-line-huge" class="manifesto__line-huge" class:manifesto__line-huge--es={locale === 'es'}>{statementLineHuge}</div>
			<div class="manifesto__line-small">
				{statementLine3Part1} <span class="manifesto__highlight">{statementLine3Highlight}</span> {statementLine3Part2}<span class="manifesto__highlight">.</span>
			</div>
		</div>

		<nav class="manifesto__pills" aria-label={resolveLocale(sitePageLabels.a11y.navCapabilities, locale)}>
			{#each pills as pill}
				<a data-testid="manifesto-pill" href={pill.href} class="manifesto__pill tap-feedback" use:boop={{ scale: 1.03, timing: 200 }}>{pill.label}</a>
			{/each}

			<div data-testid="manifesto-edge-right" class="manifesto__edge-right" aria-hidden="true" data-decorative-edge>
				<span data-testid="manifesto-edge-route" class="manifesto__coord manifesto__route">{compactRoute}</span>
				<span data-testid="manifesto-edge-full" class="manifesto__full">
					<span class="manifesto__coord">{edgeRight.lat}</span>
					<span class="manifesto__coord">{edgeRight.lng}</span>
					<span class="manifesto__separator-line"></span>
					<span class="manifesto__coord">{edgeRight.src}</span>
					<span class="manifesto__coord">{edgeRight.via}</span>
					<span class="manifesto__coord">{edgeRight.dst}</span>
					<span class="manifesto__separator-line"></span>
					<span class="manifesto__coord">{edgeRight.node}</span>
				</span>
			</div>
		</nav>
	</div>
</section>

<style>
	.manifesto {
		--manifesto-edge-quiet: 0.45;
		position: relative;
		min-height: 100svh;
		padding-bottom: env(safe-area-inset-bottom, 0px);
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		/* Clip the fixed circuit grid so it holds still with the page grid while this section scrolls. */
		clip-path: inset(0);
		background: var(--manifesto);
		cursor: crosshair;
	}

	.manifesto [data-decorative-edge] { opacity: var(--manifesto-edge-quiet); }

	.manifesto__circuit-grid {
		opacity: var(--manifesto-background-strength);
		position: fixed;
		inset: 0 0 auto;
		height: 100lvh;
		contain: strict;
		will-change: transform;
		pointer-events: none;
		background-image:
			linear-gradient(90deg, color-mix(in srgb, var(--primary) 6%, transparent) 1px, transparent 1px),
			linear-gradient(180deg, color-mix(in srgb, var(--primary) 6%, transparent) 1px, transparent 1px);
		background-size: 80px 80px;
		z-index: var(--z-base);
	}

	.manifesto__circuit-grid::after {
		content: '';
		position: absolute;
		inset: 0;
		background-image:
			radial-gradient(circle 2.5px at 80px 80px, color-mix(in srgb, var(--primary) 18%, transparent) 0%, transparent 4px),
			radial-gradient(circle 2px at 160px 160px, color-mix(in srgb, var(--primary) 12%, transparent) 0%, transparent 3px),
			radial-gradient(circle 2.5px at 240px 80px, color-mix(in srgb, var(--primary) 15%, transparent) 0%, transparent 4px),
			radial-gradient(circle 2px at 80px 240px, color-mix(in srgb, var(--primary) 10%, transparent) 0%, transparent 3px);
		background-size: 320px 320px;
	}

	.manifesto__content {
		position: relative;
		z-index: calc(var(--z-content) + 9);
		display: flex;
		flex-direction: column;
		align-items: center;
		max-width: 960px;
		padding-inline: 1.5rem;
	}

	.manifesto__prompt {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 36px;
		padding: 8px 16px;
		border: 1px solid color-mix(in srgb, var(--primary) 15%, transparent);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--primary) 4%, transparent);
	}

	.manifesto__prompt-cmd,
	.manifesto__prompt-text {
		font-family: var(--font-mono);
		font-size: var(--text-caption);
		color: var(--primary);
	}

	.manifesto__statement {
		text-align: center;
		text-transform: uppercase;
		will-change: transform;
	}

	.manifesto__line-small {
		font-family: var(--font-heading);
		font-weight: 700;
		font-size: clamp(1.5rem, 5vw, 3.5rem);
		color: var(--secondary-foreground);
		letter-spacing: -0.02em;
		line-height: 1.3;
	}

	.manifesto__line-huge {
		font-family: var(--font-heading);
		font-weight: 900;
		font-size: clamp(2.2rem, 11.5vw, 11rem);
		color: var(--primary);
		letter-spacing: -0.05em;
		line-height: 0.85;
		text-shadow: 0 0 24px color-mix(in srgb, var(--glow) 18%, transparent);
		width: max-content;
		overflow-wrap: break-word;
		max-width: 100vw;
		overflow: hidden;
	}

	.manifesto__highlight { color: var(--primary); }

	/* The Spanish word has one more letter than EN/FR. Keep the whole word visible. */
	.manifesto__line-huge--es {
		font-size: clamp(1.9rem, 10vw, 11rem);
	}

	.manifesto__pills {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin-top: 40px;
	}

	.manifesto__pill {
		display: inline-flex;
		align-items: center;
		min-block-size: var(--size-tap-min);
		font-family: var(--font-mono);
		font-size: clamp(0.75rem, 1.2vw, 1rem);
		letter-spacing: 0.04em;
		color: var(--accent-text);
		border: 1px solid color-mix(in srgb, var(--accent) 36%, transparent);
		border-radius: var(--radius-pill);
		padding: 8px 20px;
		background: color-mix(in srgb, var(--accent) 15%, transparent);
		text-decoration: none;
		transition: border-color var(--duration-normal) var(--ease-default), color var(--duration-normal) var(--ease-default), background var(--duration-normal) var(--ease-default);
	}

	.manifesto__pill:hover {
		border-color: color-mix(in srgb, var(--accent) 58%, transparent);
		background: color-mix(in srgb, var(--accent) 22%, transparent);
	}

	/* Stripes */
	.manifesto__stripe {
		position: absolute;
		overflow: hidden;
		z-index: calc(var(--z-content) + 1);
	}

	.manifesto__stripe::before {
		content: '';
		position: absolute;
	}

	.manifesto__stripe--tl { top: 0; left: 0; width: 240px; height: 240px; }
	.manifesto__stripe--tl::before {
		width: 480px; height: 480px; top: -240px; left: -240px;
		background: repeating-linear-gradient(-45deg, var(--hazard-a) 0px, var(--hazard-a) 12px, var(--hazard-b) 12px, var(--hazard-b) 24px);
		opacity: var(--opacity-subtle);
	}

	.manifesto__stripe--br { bottom: 0; right: 0; width: 240px; height: 240px; }
	.manifesto__stripe--br::before {
		width: 480px; height: 480px; bottom: -240px; right: -240px;
		background: repeating-linear-gradient(-45deg, var(--hazard-a) 0px, var(--hazard-a) 12px, var(--hazard-b) 12px, var(--hazard-b) 24px);
		opacity: var(--opacity-subtle);
	}

	.manifesto__stripe--tr { top: 0; right: 0; width: 110px; height: 110px; }
	.manifesto__stripe--tr::before {
		width: 220px; height: 220px; top: -130px; right: -130px;
		background: repeating-linear-gradient(45deg, var(--hazard-a) 0px, var(--hazard-a) 7px, var(--hazard-b) 7px, var(--hazard-b) 14px);
		opacity: var(--opacity-faint);
	}

	.manifesto__stripe--bl { bottom: 0; left: 0; width: 110px; height: 110px; }
	.manifesto__stripe--bl::before {
		width: 220px; height: 220px; bottom: -130px; left: -130px;
		background: repeating-linear-gradient(45deg, var(--hazard-a) 0px, var(--hazard-a) 7px, var(--hazard-b) 7px, var(--hazard-b) 14px);
		opacity: var(--opacity-faint);
	}

	/* Beck lines, roundels, and left edge */
	.manifesto__beck-line {
		position: absolute;
		background: color-mix(in srgb, var(--primary) 14%, transparent);
		z-index: var(--z-content);
	}

	.manifesto__beck-h { height: 2px; }
	.manifesto__beck-v { width: 2px; }
	.manifesto__beck-d45 { height: 2px; transform-origin: left center; transform: rotate(-45deg); }
	.manifesto__beck-d135 { height: 2px; transform-origin: left center; transform: rotate(45deg); }

	.manifesto__roundel {
		position: absolute;
		display: flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-mono);
		font-size: 9px;
		font-weight: 600;
		letter-spacing: 1px;
		z-index: calc(var(--z-content) + 1);
		white-space: nowrap;
		pointer-events: none;
	}

	.manifesto__roundel-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 1.5px solid var(--line-color-border);
		background: var(--line-color-bg);
		flex-shrink: 0;
	}

	.manifesto__roundel-name { color: var(--line-color-text); }

	.manifesto__roundel--t0 { left: 155px; top: 116px; }
	.manifesto__roundel--t1 { right: 115px; top: 195px; }
	.manifesto__roundel--t2 { right: 178px; bottom: 210px; }
	.manifesto__roundel--t3 { left: 155px; bottom: 176px; }
	.manifesto__roundel--t4 { left: 260px; top: 60px; }
	.manifesto__roundel--t5 { right: 80px; top: 80px; }
	.manifesto__roundel--t6 { left: 80px; top: 260px; }
	.manifesto__roundel--t7 { right: 200px; bottom: 128px; }
	.manifesto__roundel--t8 { left: 300px; bottom: 100px; }

	.manifesto__edge-left {
		position: absolute;
		left: 20px;
		top: 50%;
		transform: translateY(-50%);
		writing-mode: vertical-rl;
		display: flex;
		align-items: center;
		gap: 16px;
		z-index: calc(var(--z-content) + 2);
	}

	.manifesto__readout {
		font-family: var(--font-mono);
		font-size: 9px;
		letter-spacing: 3px;
		color: var(--muted-foreground);
		text-transform: uppercase;
	}

	.manifesto__spacer-active { width: 6px; height: 6px; flex-shrink: 0; }
	.manifesto__spacer-inactive { width: 5px; height: 5px; flex-shrink: 0; }

	/* Top measurement ticks */
	.manifesto__edge-top {
		position: absolute;
		top: 16px;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		gap: 80px;
		z-index: calc(var(--z-content) + 2);
	}

	.manifesto__tick {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}

	.manifesto__tick-line {
		width: 1px;
		height: 12px;
		background: color-mix(in srgb, var(--primary) 22%, transparent);
	}

	.manifesto__tick-label {
		font-family: var(--font-mono);
		font-size: 8px;
		letter-spacing: 1px;
		color: var(--muted-foreground);
	}

	/* Bottom status bar */
	.manifesto__edge-bottom {
		position: absolute;
		bottom: 16px;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 20px;
		z-index: calc(var(--z-content) + 2);
		font-family: var(--font-mono);
		font-size: 9px;
		letter-spacing: 1px;
		color: var(--muted-foreground);
		white-space: nowrap;
	}

	.manifesto__separator {
		width: 1px;
		height: 10px;
		background: color-mix(in srgb, var(--primary) 20%, transparent);
		flex-shrink: 0;
	}

	/* Transit chevrons and badges */
	.manifesto__chevrons {
		position: absolute;
		display: flex;
		gap: 6px;
		z-index: calc(var(--z-content) + 2);
	}

	.manifesto__chevrons--right { right: 60px; top: 110px; flex-direction: row; }
	.manifesto__chevrons--down { left: 80px; top: 60px; flex-direction: column; }

	.manifesto__chevron {
		width: 12px;
		height: 12px;
		border-right: 2px solid var(--primary);
		border-bottom: 2px solid var(--primary);
		opacity: var(--opacity-dim);
	}

	.manifesto__chevrons--right .manifesto__chevron { transform: rotate(-45deg); }
	.manifesto__chevrons--down .manifesto__chevron { transform: rotate(45deg); }

	.manifesto__badge {
		position: absolute;
		font-family: var(--font-mono);
		font-size: 8px;
		letter-spacing: 2px;
		color: var(--accent-text);
		border: 1px solid color-mix(in srgb, var(--accent-text) 25%, transparent);
		border-radius: var(--radius-sm);
		padding: 3px 8px;
		text-transform: uppercase;
		z-index: calc(var(--z-content) + 2);
	}

	.manifesto__badge--platform { right: 50px; bottom: 60px; }
	.manifesto__badge--direction { left: 50px; top: 55px; }

	/* Right coordinate readout */
	.manifesto__edge-right {
		position: absolute;
		top: calc(100% + 24px);
		/* Reserve the right-hand hatch/roundel column, including 16px of visual clearance. */
		right: calc(50% - 50vw + 300px);
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: max-content;
		max-width: calc(100vw - 16px);
		z-index: calc(var(--z-content) + 2);
	}

	.manifesto__full { display: contents; }
	.manifesto__route { display: none; }

	.manifesto__coord {
		font-family: var(--font-mono);
		font-size: 9px;
		line-height: 1.5;
		letter-spacing: 1px;
		color: var(--muted-foreground);
		text-transform: uppercase;
		white-space: nowrap;
	}

	.manifesto__separator-line {
		width: 24px;
		height: 1px;
		background: color-mix(in srgb, var(--primary) 20%, transparent);
		margin-block: 4px;
	}

	@media (--tablet-max) {
		.manifesto__beck-line { display: none; }
		.manifesto__roundel { font-size: 7px; }
		.manifesto__roundel-dot { width: 8px; height: 8px; }
		.manifesto__chevrons { opacity: var(--opacity-faint); }
		.manifesto__badge { font-size: 6px; padding: 2px 6px; }
	}

	@media (max-height: 840px), (min-width: 641px) and (max-width: 1023px) {
		.manifesto__edge-right { display: grid; grid-template-columns: repeat(2, max-content); gap: 0 12px; }
		.manifesto__coord { line-height: 1.3; }
		.manifesto__separator-line { display: none; }
	}

	@media (min-width: 641px) and (max-width: 1023px) and (max-height: 840px) {
		.manifesto__content, .manifesto__pills { position: static; }
		.manifesto__edge-right { top: auto; right: 264px; bottom: 48px; }
	}

	@media (max-width: 640px) {
		/* Let the full phone readout use the section as its CSS containing block. */
		.manifesto__content, .manifesto__pills { position: static; }
		.manifesto__pill { font-size: 12px; padding: 12px 16px; min-height: 44px; }
		.manifesto__pills { gap: 6px; }
		.manifesto__stripe--tl, .manifesto__stripe--br { width: 160px; height: 160px; }
		.manifesto__stripe--tr, .manifesto__stripe--bl { width: 80px; height: 80px; }
		.manifesto__edge-left { left: 8px; font-size: 7px; gap: 16px; }
		.manifesto__edge-right { top: auto; right: auto; bottom: 56px; left: 80px; display: flex; gap: 0; }
		.manifesto__coord { line-height: 1.3; }
		.manifesto__separator-line { display: none; }
	}

	@media (max-width: 360px) {
		.manifesto__edge-right { top: 124px; right: 8px; bottom: auto; left: auto; }
	}

	@media (max-width: 340px) {
		.manifesto__edge-right { top: 160px; right: auto; left: 0; }
	}

	@media (min-width: 360px) and (max-width: 640px) and (min-height: 880px) {
		.manifesto__pills { position: relative; }
		.manifesto__edge-right { top: calc(100% + 24px); right: calc(50% - 50vw + 32px); bottom: auto; left: auto; }
	}

	@media (max-width: 360px) and (max-height: 840px) {
		.manifesto__pills { position: relative; }
		/* One line fits the existing 40px gap with at least 8px above and below. */
		.manifesto__edge-right { top: -19.7px; right: 50%; bottom: auto; left: auto; transform: translateX(50%); }
		.manifesto__full { display: none; }
		.manifesto__route { display: block; }
	}
</style>
