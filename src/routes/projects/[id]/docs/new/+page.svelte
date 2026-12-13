<script lang="ts">
	import { resolve } from '$app/paths';
	import DocForm from '#lib/components/DocForm.svelte';
	import DocsCrumbs from '#lib/components/DocsCrumbs.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const folder = $derived(data.path.at(-1));
	const cancelHref = $derived(
		folder
			? resolve('/projects/[id]/docs/folders/[folderId]', {
					id: data.project.id,
					folderId: folder.id
				})
			: resolve('/projects/[id]/docs', { id: data.project.id })
	);
</script>

<svelte:head>
	<title>New doc · {data.project.name} · Trailhead</title>
</svelte:head>

<DocsCrumbs project={data.project} path={data.path} />

<h1>New doc</h1>

<DocForm values={form?.values} errors={form?.errors} submitLabel="Save doc" {cancelHref} />

<style>
	h1 {
		color: var(--tool);
		margin-bottom: calc(var(--space) * 3);
	}
</style>
