<script lang="ts" module>
	export interface PreparedTableCell {
		readonly html: string;
		readonly standalone: boolean;
	}

	export type PreparedTableRows = readonly (readonly PreparedTableCell[])[];
	export type PreparedTables = Readonly<Record<string, PreparedTableRows>>;
</script>

<script lang="ts">
	import type { TableBlock } from '@repo/shared';
	import { stripHtml } from '@repo/shared/utils/text';
	import { sitePageLabels } from '#lib/content/site-page-labels.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';

	const locale = getLocale();

	let {
		data,
		preparedRows,
	}: {
		data: TableBlock['data'];
		preparedRows?: PreparedTableRows;
	} = $props();

	const plainRows = $derived(
		preparedRows ? null : data.content.map((row) => row.map((cell) => stripHtml(cell))),
	);

	// Name the focusable scroll region from authored copy, in the post's language.
	const label = $derived(
		(preparedRows
			? preparedRows[0]?.map((cell) => stripHtml(cell.html))
			: plainRows?.[0]
		)
			?.filter(Boolean)
			.join(' · ') || resolveLocale(sitePageLabels.ui.tableRegionFallback, locale),
	);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to focus this overflow region to scroll it.) -->
<div class="table-scroll" role="region" aria-label={label} tabindex="0">
	<table class="table-content">
		{#if preparedRows}
			{#if data.withHeadings && preparedRows.length}
				<thead><tr>{#each preparedRows[0] as cell}<th scope="col" class:standalone-link={cell.standalone}>{@html cell.html}</th>{/each}</tr></thead>
			{/if}
			<tbody>
				{#each data.withHeadings ? preparedRows.slice(1) : preparedRows as row}
					<tr>{#each row as cell, column}
						{#if data.withRowHeadings && column === 0}
							<th scope="row" class:standalone-link={cell.standalone}>{@html cell.html}</th>
						{:else}
							<td class:standalone-link={cell.standalone}>{@html cell.html}</td>
						{/if}
					{/each}</tr>
				{/each}
			</tbody>
		{:else if plainRows}
			{#if data.withHeadings && plainRows.length}
				<thead><tr>{#each plainRows[0] as cell}<th scope="col">{cell}</th>{/each}</tr></thead>
			{/if}
			<tbody>
				{#each data.withHeadings ? plainRows.slice(1) : plainRows as row}
					<tr>{#each row as cell, column}
						{#if data.withRowHeadings && column === 0}
							<th scope="row">{cell}</th>
						{:else}
							<td>{cell}</td>
						{/if}
					{/each}</tr>
				{/each}
			</tbody>
		{/if}
	</table>
</div>

<style>
	.table-scroll {
		min-width: 0;
		max-width: 100%;
		overflow-x: auto;
		margin-block: 1.5em;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
	}
	.table-scroll:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.table-scroll > table.table-content {
		display: table;
		width: 100%;
		border-collapse: collapse;
		font: inherit;
		color: inherit;
	}
	th, td {
		min-width: 12ch;
		padding: 0.65em 0.85em;
		text-align: start;
		vertical-align: top;
		overflow-wrap: normal;
		border: 1px solid var(--border-subtle);
	}
	th { font-weight: 600; color: var(--foreground); background: var(--card); }
	:is(th, td):has(:global(a[href])) {
		line-height: max(24px, 1.7em);
	}
	:is(th, td) :global(a[href]) {
		color: var(--primary);
		text-decoration: underline;
		line-height: inherit;
		/* Inline boxes exclude the line-height's leading from their clickable area. */
		padding-block: 1px;
	}
	.standalone-link :global(a[href]) {
		display: inline-block;
		min-block-size: 44px;
		min-inline-size: 44px;
		max-inline-size: 100%;
		align-content: center;
		vertical-align: middle;
	}
</style>
