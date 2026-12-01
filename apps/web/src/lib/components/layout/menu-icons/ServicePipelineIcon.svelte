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
	<ellipse cx="6" cy="7" rx="3.5" ry="1.75" />
	<path d="M2.5 7v5.5c0 1.2 1.6 2 3.5 2s3.5-.8 3.5-2V7" />
	<path d="M9.5 10h2.5M15.5 7.5h3v4" />
	<path d="m12 7.5 2-3 2 3-2 3Z" />
	<rect x="14.5" y="12.5" width="7" height="8" rx="1.5" />
	<path d="M17 15.5h2M17 18h1.5" />
</svg>
