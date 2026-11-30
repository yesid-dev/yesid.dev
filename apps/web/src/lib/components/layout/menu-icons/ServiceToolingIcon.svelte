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
	<rect x="2.5" y="4" width="19" height="16" rx="2" />
	<path d="M2.5 8.5h19M6 6.25h.01M9.5 6.25h8.5" />
	<path d="M6 12.5h3.5M6 16.5h3.5" />
	<rect x="12" y="11.25" width="6.5" height="2.5" rx="1" />
	<rect x="12" y="15.25" width="6.5" height="2.5" rx="1" />
</svg>
