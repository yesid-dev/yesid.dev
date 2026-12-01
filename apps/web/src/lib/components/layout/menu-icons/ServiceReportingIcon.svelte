<script lang="ts">
	let { class: className = '' }: { class?: string } = $props();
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
	<path d="M3.5 4v16.5H20.5" />
	<rect x="6.5" y="14" width="3" height="6.5" rx="0.75" />
	<rect x="11.5" y="11" width="3" height="9.5" rx="0.75" />
	<rect x="16.5" y="8" width="3" height="12.5" rx="0.75" />
	<path d="m6.5 10 4.5-4 3.5 1.5L19.5 3.5m-3.5 0h3.5V7" />
</svg>
