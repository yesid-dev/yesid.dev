<!--
  Education card: two schools on orange station rings. In narrow containers the school mark
  stacks above the text so program names never break mid-word.
-->
<script lang="ts">
	import type { AboutEducationItem } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { Card } from '@yesid/ui/card';
	import AboutCardHeading from './AboutCardHeading.svelte';

	const locale = getLocale();

	let {
		education,
		heading,
	}: {
		education: readonly AboutEducationItem[];
		heading: string;
	} = $props();
</script>

<Card class="edu-card h-full p-3" data-testid="about-education">
	<div class="relative flex h-full flex-col">
		<AboutCardHeading text={heading} />
		<div class="edu-line mt-4 flex flex-1 flex-col justify-center">
			{#each education as item}
				{@const school = resolveLocale(item.school, locale)}
				{@const program = resolveLocale(item.program, locale)}
				<div class="edu-stop">
					<div class="edu-mark">
						<img
							src={item.icon === 'champlain'
								? '/images/about/edu-champlain.svg'
								: '/images/about/edu-bishops.svg'}
							alt=""
							width="40"
							height="40"
							loading="lazy"
						/>
					</div>
					<div class="min-w-0">
						<div class="school">{school}</div>
						<div class="program">{program}</div>
					</div>
				</div>
			{/each}
		</div>
	</div>
</Card>

<style>
	:global(.edu-card) {
		container: about-education / inline-size;
	}

	.edu-line {
		position: relative;
		gap: 1.1rem;
		padding-left: 0.35rem;
	}

	.edu-stop {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 0.9rem;
	}

	/* Transparent centre inside the orange wayfinding ring so each school mark stays clear. */
	.edu-mark {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		flex: 0 0 auto;
		border-radius: var(--radius-pill);
		border: 2px solid color-mix(in srgb, var(--primary) 55%, transparent);
	}

	.edu-mark img {
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
	}

	.school,
	.program {
		overflow-wrap: normal;
		word-break: normal;
		hyphens: none;
	}

	.school {
		font-family: var(--font-heading);
		font-size: var(--text-small);
		font-weight: 800;
		letter-spacing: -0.01em;
		line-height: 1.2;
		color: var(--foreground);
	}

	.program {
		margin-top: 0.25rem;
		font-size: var(--text-small);
		line-height: 1.45;
		color: var(--secondary-foreground);
	}

	@container about-education (max-width: 260px) {
		.edu-stop {
			grid-template-columns: minmax(0, 1fr);
			justify-items: start;
			gap: 0.5rem;
		}
	}
</style>
