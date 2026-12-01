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
	<rect x="2.5" y="3.5" width="8.5" height="7.5" rx="1.5" />
	<rect x="13" y="13" width="8.5" height="7.5" rx="1.5" />
	<path d="M2.5 6.5h8.5M13 16h8.5M11 7.5h6V13" />
	<path d="M5 8.75h2.5M15.5 18.25h2.5" />
</svg>
