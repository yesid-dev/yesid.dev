<!-- Inline heading marks are HTML; omit permalinks when stripped text yields an empty slug. -->
<script lang="ts">
	import type { HeaderBlock } from '@repo/shared';
	import { kebabSlug, stripHtml } from '@repo/shared/utils/text';
	import { HeadingPermalink } from '@yesid/ui/brand';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';

	const permalinkLabel = { en: 'Link to this section', fr: 'Lien vers cette section', es: 'Enlace a esta sección' };
	const locale = getLocale();
	const uid = $props.id();

	let { data, id, aliasId }: { data: HeaderBlock['data']; id?: string; aliasId?: string } = $props();

	const tag = $derived(`h${Math.min(6, Math.max(1, data.level))}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6');
	const headingId = $derived(id ?? kebabSlug(stripHtml(data.text)));
	const focusProps = $derived(id ? { tabindex: -1 } : {});
	const showAnchor = $derived(headingId !== '' && data.level >= 2 && data.level <= 4);
	// The permalink sits inside its heading, so the heading takes its name from the text alone.
	const textId = $derived(showAnchor ? `${uid}-text` : undefined);
</script>

<svelte:element this={tag} id={headingId} {...focusProps} aria-labelledby={textId}>
	{#if aliasId}<span id={aliasId} class="legacy-heading-anchor" aria-hidden="true"></span>{/if}
	{#if showAnchor}
		<span id={textId}>{@html data.text}</span><HeadingPermalink target={headingId} label={resolveLocale(permalinkLabel, locale)} />
	{:else}
		{@html data.text}
	{/if}
</svelte:element>

<style>
	.legacy-heading-anchor { display: block; height: 0; scroll-margin-top: calc(var(--nav-clearance, 5.5rem) + 1rem); }
</style>
