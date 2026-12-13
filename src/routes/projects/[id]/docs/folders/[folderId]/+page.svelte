<script lang="ts">
	import DocsFolderView from '#lib/components/DocsFolderView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.folder?.name} · Docs & Files · {data.project.name} · Trailhead</title>
</svelte:head>

<DocsFolderView
	project={data.project}
	folder={data.folder}
	path={data.path}
	tree={data.tree}
	folders={data.folders}
	items={data.items}
	{form}
/>
