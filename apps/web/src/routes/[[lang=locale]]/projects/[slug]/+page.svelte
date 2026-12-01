<!-- Project detail page: /projects/[slug] -->
<script lang="ts">
	import ProjectDetailPage from '#lib/components/projects/ProjectDetailPage.svelte';

	let { data } = $props();
</script>

<ProjectDetailPage
	project={data.project}
	services={data.services}
	serviceSvgContents={data.serviceSvgContents}
	readme={data.readme}
	readmeToc={data.readmeToc}
	codeHighlights={data.codeHighlights}
	preparedTables={data.preparedTables}
/>
