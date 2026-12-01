<!--
  NestedList.svelte renders Editor.js `nestedlist` blocks recursively.
  Inline marks live as HTML inside item.content and render via raw HTML output.
-->
<script lang="ts">
	import type { NestedListItem } from '@repo/shared';
	import Self from './NestedList.svelte';

	let {
		style,
		items,
	}: {
		style: 'unordered' | 'ordered';
		items: NestedListItem[];
	} = $props();
</script>

<svelte:element this={style === 'ordered' ? 'ol' : 'ul'}>
	{#each items as item, i (i)}
		<li>
			{@html item.content}
			{#if item.items.length > 0}
				<Self {style} items={item.items} />
			{/if}
		</li>
	{/each}
</svelte:element>
