<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DocsFolder } from '#lib/server/db/schema.ts';

	// "Project › Docs & Files › Folder › Subfolder" above a doc, file or link.
	let { project, path }: { project: { id: string; name: string }; path: DocsFolder[] } = $props();
</script>

<p class="back">
	<a href={resolve('/projects/[id]', { id: project.id })}>{project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/docs', { id: project.id })}>Docs & Files</a>
	{#each path as crumb (crumb.id)}
		<span class="muted">›</span>
		<a
			href={resolve('/projects/[id]/docs/folders/[folderId]', {
				id: project.id,
				folderId: crumb.id
			})}
		>
			{crumb.name}
		</a>
	{/each}
</p>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
</style>
