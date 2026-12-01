<!-- Blog detail page: /blog/[slug] -->
<script lang="ts">
	import BlogDetailPage from '#lib/components/blog/BlogDetailPage.svelte';

	let { data } = $props();
</script>

<BlogDetailPage
	post={data.post}
	body={data.body}
	readingTime={data.readingTime}
	wordCount={data.wordCount}
	headings={data.headings}
	codeHighlights={data.codeHighlights}
	preparedTables={data.preparedTables}
/>
