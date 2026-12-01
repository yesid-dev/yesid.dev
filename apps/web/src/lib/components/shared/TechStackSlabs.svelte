<script lang="ts">
	import { cn } from '@yesid/ui/cn';

	let {
		items,
		class: className = '',
	}: {
		items: readonly string[];
		class?: string;
	} = $props();
</script>

<div class={cn('stack-pills', className)}>
	{#each items as tech}
		<span class="stack-pill">{tech}</span>
	{/each}
</div>

<style>
	/* Connected vertical stack of technology slabs. */
	.stack-pills {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0;
	}

	.stack-pill {
		font-family: var(--font-mono);
		font-size: var(--text-caption);
		padding: 0.45rem 0.7rem;
		border: 1.5px solid var(--primary);
		border-bottom-width: 0;
		border-radius: 0;
		color: var(--primary);
		background: color-mix(in srgb, var(--primary) 5%, transparent);
		cursor: default;
		text-align: left;
	}

	.stack-pill:first-child {
		border-top-left-radius: var(--radius-md);
		border-top-right-radius: var(--radius-md);
	}

	.stack-pill:last-child {
		border-bottom-width: 1.5px;
		border-bottom-left-radius: var(--radius-md);
		border-bottom-right-radius: var(--radius-md);
	}
</style>
