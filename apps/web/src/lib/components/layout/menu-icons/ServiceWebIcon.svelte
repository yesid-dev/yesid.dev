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
	<rect x="2.5" y="3.5" width="19" height="13.5" rx="2" />
	<path d="M8 20.5h8M12 17v3.5M2.5 13.5h19" />
	<rect x="5.5" y="6.5" width="4.5" height="4.5" rx="0.75" />
	<path d="M13 7.5h5.5M13 10.5h3.5" />
</svg>
