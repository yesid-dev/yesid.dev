<!--
  Quote.svelte renders Editor.js `quote` blocks.
  Multi-paragraph quotes arrive as consecutive quote blocks in BlockRenderer.
-->
<script lang="ts">
	import type { QuoteBlock } from '@repo/shared';

	let { data }: { data: QuoteBlock['data'] } = $props();

	const textAlign = $derived(
		data.alignment === 'center' ? 'center' : data.alignment === 'right' ? 'right' : 'left'
	);
</script>

<blockquote style:text-align={textAlign}>
	{@html data.text}
	{#if data.caption}
		<cite>{@html data.caption}</cite>
	{/if}
</blockquote>

<style>
	blockquote {
		border-left: 3px solid var(--primary);
		padding-left: 1rem;
		margin: 1.5rem 0;
		color: var(--secondary-foreground);
		font-style: italic;
	}
	cite {
		display: block;
		margin-top: 0.5rem;
		font-size: var(--text-mono);
		font-style: normal;
		color: var(--secondary-foreground);
	}
</style>
