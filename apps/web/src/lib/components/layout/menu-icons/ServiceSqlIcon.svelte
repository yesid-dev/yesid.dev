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
	<ellipse cx="12" cy="5.5" rx="7" ry="2.5" />
	<path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13" />
	<path d="M5 10.5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
	<path d="m9.5 15.5-1.75 1.5 1.75 1.5m5-3 1.75 1.5-1.75 1.5" />
</svg>
