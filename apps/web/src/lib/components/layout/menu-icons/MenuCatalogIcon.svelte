<script lang="ts" module>
	type SvgShape = readonly [
		tag: 'circle' | 'ellipse' | 'path' | 'rect',
		attrs: Readonly<Record<string, string | number>>,
	];

	export const CATALOG_ICON_SHAPES = {
		'service-database.svg': [
			['rect', { x: 2.5, y: 3.5, width: 8.5, height: 7.5, rx: 1.5 }],
			['rect', { x: 13, y: 13, width: 8.5, height: 7.5, rx: 1.5 }],
			['path', { d: 'M2.5 6.5h8.5M13 16h8.5M11 7.5h6V13' }],
			['path', { d: 'M5 8.75h2.5M15.5 18.25h2.5' }],
		],
		'service-pipeline.svg': [
			['ellipse', { cx: 6, cy: 7, rx: 3.5, ry: 1.75 }],
			['path', { d: 'M2.5 7v5.5c0 1.2 1.6 2 3.5 2s3.5-.8 3.5-2V7' }],
			['path', { d: 'M9.5 10h2.5M15.5 7.5h3v4' }],
			['path', { d: 'm12 7.5 2-3 2 3-2 3Z' }],
			['rect', { x: 14.5, y: 12.5, width: 7, height: 8, rx: 1.5 }],
			['path', { d: 'M17 15.5h2M17 18h1.5' }],
		],
		'service-reporting.svg': [
			['path', { d: 'M3.5 4v16.5H20.5' }],
			['rect', { x: 6.5, y: 14, width: 3, height: 6.5, rx: 0.75 }],
			['rect', { x: 11.5, y: 11, width: 3, height: 9.5, rx: 0.75 }],
			['rect', { x: 16.5, y: 8, width: 3, height: 12.5, rx: 0.75 }],
			['path', { d: 'm6.5 10 4.5-4 3.5 1.5L19.5 3.5m-3.5 0h3.5V7' }],
		],
		'service-web.svg': [
			['rect', { x: 2.5, y: 3.5, width: 19, height: 13.5, rx: 2 }],
			['path', { d: 'M8 20.5h8M12 17v3.5M2.5 13.5h19' }],
			['rect', { x: 5.5, y: 6.5, width: 4.5, height: 4.5, rx: 0.75 }],
			['path', { d: 'M13 7.5h5.5M13 10.5h3.5' }],
		],
		'own-project': [
			['circle', { cx: 12, cy: 12, r: 9 }],
			['circle', { cx: 12, cy: 12, r: 4.5 }],
		],
	} as const satisfies Record<string, readonly SvgShape[]>;

	export type CatalogIconKey = keyof typeof CATALOG_ICON_SHAPES;
</script>

<script lang="ts">
	let {
		icon,
		class: className = '',
	}: {
		icon: CatalogIconKey;
		class?: string;
	} = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	class={className}
>
	{#each CATALOG_ICON_SHAPES[icon] as [tag, attrs]}
		<svelte:element this={tag} {...attrs} />
	{/each}
</svg>
