<!-- Matching train and rocket path structures allow reversible interpolation without losing shapes. -->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { prefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import { pointerCardHover } from '#lib/motion/actions/pointerHover.ts';
	import { createMorphGate } from '#lib/motion/utils/morphGate.ts';
	import { Card } from '@yesid/ui/card';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import {
		TRAIN_ROCKET_SHAPES,
		TRAIN_ROCKET_VIEWBOX,
	} from './train-rocket-shapes.js';

	const locale = getLocale();
	const trainAria = sitePageLabels.a11y;

	// Pre-parse each shape into a number-stripped skeleton plus train/rocket number vectors.
	// Structural parity guarantees equal-length vectors; a mismatch snaps at t >= 0.5.
	const NUM = /-?\d+\.?\d*/g;
	const nums = (d: string): number[] => (d.match(NUM) ?? []).map(Number);
	const skeleton = (d: string): string[] => d.split(NUM);
	const rgb = (hex: string): [number, number, number] => {
		const h = hex.replace('#', '');
		return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
	};

	const parsed = TRAIN_ROCKET_SHAPES.map((s) => {
		const tN = nums(s.train.d);
		const rN = nums(s.rocket.d);
		return {
			id: s.id,
			parts: skeleton(s.train.d),
			parity: tN.length === rN.length,
			trainN: tN,
			rocketN: rN,
			trainRGB: rgb(s.train.fill),
			rocketRGB: rgb(s.rocket.fill),
			trainD: s.train.d,
			rocketD: s.rocket.d,
			trainFill: `rgb(${rgb(s.train.fill).join(',')})`,
		};
	});

	const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
	const DURATION_MS = 420;
	const BACK_OVERSHOOT = 1.6 * 1.525;
	const backInOut = (t: number): number => {
		const p = t * 2;
		if (p < 1) return 0.5 * p * p * ((BACK_OVERSHOOT + 1) * p - BACK_OVERSHOOT);
		const q = p - 2;
		return 0.5 * (q * q * ((BACK_OVERSHOOT + 1) * q + BACK_OVERSHOOT) + 2);
	};

	// Mutate SVG path attributes directly in rAF instead of rebuilding reactive arrays every frame.
	let progress = 0;
	let pathEls: Array<SVGPathElement | undefined> = [];

	function paintProgress(t: number, settled = false): void {
		progress = t;
		for (const [idx, p] of parsed.entries()) {
			const el = pathEls[idx];
			if (!el) continue;
			let d: string;
			if (settled) {
				d = t >= 0.5 ? p.rocketD : p.trainD;
			} else if (p.parity) {
				let out = '';
				for (const [i, part] of p.parts.entries()) {
					out += part;
					const from = p.trainN[i];
					const to = p.rocketN[i];
					if (from !== undefined && to !== undefined) out += lerp(from, to, t).toFixed(2);
				}
				d = out;
			} else {
				d = t >= 0.5 ? p.rocketD : p.trainD;
			}
			const r = Math.round(lerp(p.trainRGB[0], p.rocketRGB[0], t));
			const g = Math.round(lerp(p.trainRGB[1], p.rocketRGB[1], t));
			const b = Math.round(lerp(p.trainRGB[2], p.rocketRGB[2], t));
			el.setAttribute('d', d);
			el.setAttribute('fill', `rgb(${r},${g},${b})`);
		}
	}

	let hovered = $state(false);
	let tapped = $state(false);
	let launched = $derived(hovered || tapped);

	let rafId: number | null = null;
	function cancelFrame(): void {
		if (rafId !== null) {
			cancelAnimationFrame(rafId);
			rafId = null;
		}
	}

	const gate = createMorphGate({
		play(launch, done) {
			const target = launch ? 1 : 0;
			cancelFrame();
			if ($prefersReducedMotion) {
				paintProgress(target, true);
				done();
				return;
			}
			const from = progress;
			let startedAt = -1;
			const step = (now: number) => {
				if (startedAt < 0) startedAt = now;
				const elapsed = Math.min(1, Math.max(0, (now - startedAt) / DURATION_MS));
				paintProgress(lerp(from, target, backInOut(elapsed)), false);
				if (elapsed < 1) {
					rafId = requestAnimationFrame(step);
				} else {
					rafId = null;
					paintProgress(target, true);
					done();
				}
			};
			rafId = requestAnimationFrame(step);
		},
	});

	$effect(() => {
		gate.set(launched);
	});

	function onClick() {
		tapped = !tapped;
	}

	onDestroy(() => {
		gate.destroy();
		cancelFrame();
	});
</script>

<Card class="flex h-full items-center justify-center" data-testid="about-train" data-register="expressive">
	<button
		type="button"
		class="train-rocket"
		data-testid="about-train-button"
		aria-pressed={tapped}
		aria-label={launched
			? resolveLocale(trainAria.trainRocket, locale)
			: resolveLocale(trainAria.trainLaunch, locale)}
		use:pointerCardHover={(hovering) => (hovered = hovering)}
		onclick={onClick}
	>
		<svg viewBox={TRAIN_ROCKET_VIEWBOX} width="120" height="120" aria-hidden="true">
			{#each parsed as shape, idx (shape.id)}
				<path
					bind:this={pathEls[idx]}
					d={shape.trainD}
					fill={shape.trainFill}
					stroke="#FFFFFF"
					stroke-width="2.5"
					stroke-linejoin="round"
				/>
			{/each}
		</svg>
	</button>
</Card>

<style>
	.train-rocket {
		appearance: none;
		border: none;
		background: transparent;
		padding: 0;
		cursor: pointer;
		display: grid;
		place-items: center;
		border-radius: var(--radius-md);
	}

	.train-rocket:focus-visible {
		outline: 2px solid var(--ring);
		outline-offset: 4px;
	}

	.train-rocket svg {
		display: block;
		overflow: visible;
	}
</style>
