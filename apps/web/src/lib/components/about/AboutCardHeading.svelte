<!-- About card heading in sentence case and reading ink. -->
<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '@yesid/ui/cn';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { sentenceCase } from './about-copy.ts';

	let {
		text,
		overlay = false,
		class: className = '',
		...rest
	}: {
		text: string;
		/** Float top-left over card imagery with a subtle text halo. */
		overlay?: boolean;
		class?: string;
	} & HTMLAttributes<HTMLHeadingElement> = $props();

	const locale = getLocale();
</script>

<h2
	class={cn('about-card-heading', overlay && 'about-card-heading--overlay', className)}
	data-slot="card-heading"
	{...rest}
>
	{sentenceCase(text, locale)}
</h2>

<style>
	.about-card-heading {
		margin: 0;
		font-family: var(--font-heading);
		font-size: var(--text-body);
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: -0.005em;
		color: var(--foreground);
		text-wrap: balance;
	}

	.about-card-heading--overlay {
		position: absolute;
		z-index: 20;
		inset-block-start: 0.75rem;
		inset-inline-start: 1rem;
		max-inline-size: calc(100% - 2rem);
		text-shadow:
			0 1px 2px var(--background),
			0 0 10px color-mix(in srgb, var(--background) 88%, transparent);
	}
</style>
