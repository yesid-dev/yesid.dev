<!-- The link that closes a rail card, under its hand-drawn line. -->
<script lang="ts">
	import { Separator } from '@yesid/ui/separator';

	let { href, label }: { href: string; label: string } = $props();
</script>

<a {href} class="rail-card-link tap-feedback">
	<Separator variant="hand-drawn" class="absolute inset-x-0 -top-[4px]" data-testid="content-divider" />
	{label}
</a>

<style>
	.rail-card-link {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-block-size: var(--size-tap-min);
		font-family: var(--font-mono);
		font-size: var(--text-caption);
		color: var(--primary);
		text-decoration: none;
		margin-top: 0.5rem;
		padding-top: 0.75rem;
		transition: opacity var(--duration-fast);
	}
	.rail-card-link:hover {
		text-decoration: underline;
	}
</style>
