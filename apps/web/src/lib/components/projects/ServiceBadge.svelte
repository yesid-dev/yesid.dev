<!--
  Pill badge showing a service's SVG icon + title in the project detail sidebar.
  Lifts 1px and lights its edge on hover and keyboard focus, plus SVG morph.
-->
<script lang="ts">
	import type { Service } from '#lib/types.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { localizeHref } from '#lib/utils/locale-routing.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { serviceLineColor } from '#lib/utils/service-colors.ts';
	import { pointerHover } from '#lib/motion/actions/pointerHover.ts';
	import SvgIcon from '#lib/components/brand/SvgIcon.svelte';

	const locale = getLocale();

	let {
		service,
		svgContent,
	}: {
		service: Service;
		svgContent: string;
	} = $props();

	let badgeHovered = $state(false);
	const lineColor = $derived(serviceLineColor(service.id));
</script>

<a
	href={localizeHref(`/services/${service.id}`, locale)}
	class="service-badge inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 no-underline"
	data-testid="work-service-badge"
	use:pointerHover={(hovering) => (badgeHovered = hovering)}
>
	{#if svgContent}
		<SvgIcon {svgContent} size={28} framed={false} trigger="scroll" hovered={badgeHovered} />
	{/if}
	<span class="inline-flex items-start gap-2 font-mono text-caption leading-tight text-[var(--foreground)] md:text-mono">
		<span class="first-line-bullet" style="background: {lineColor};" aria-hidden="true"></span>
		<span>{resolveLocale(service.title, locale)}</span>
	</span>
</a>

<style>
	.service-badge {
		border-color: color-mix(in srgb, var(--primary) 40%, transparent);
		transition:
			background-color var(--duration-normal) var(--ease-default),
			border-color var(--duration-normal) var(--ease-default),
			transform var(--duration-normal) var(--ease-default);
	}
	.service-badge:is(:hover, :focus-visible) {
		background-color: var(--surface-4);
		border-color: var(--border-brand-active);
		transform: translateY(-1px);
	}
	@media (prefers-reduced-motion: reduce) {
		.service-badge:is(:hover, :focus-visible) {
			transform: none;
		}
	}
</style>
