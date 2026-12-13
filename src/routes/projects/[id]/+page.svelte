<script lang="ts">
	import { resolve } from '$app/paths';
	import PinButton from '#lib/components/PinButton.svelte';
	import ToolBadge from '#lib/components/ToolBadge.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const project = $derived(data.project);
	const tools = $derived(project.tools.filter((t) => t.enabled));
</script>

<svelte:head>
	<title>{project.name} · Trailhead</title>
</svelte:head>

<article class="panel">
	<header>
		<div class="top">
			<PinButton id={project.id} pinned={project.pinned} />
			<a class="btn" href={resolve('/projects/[id]/settings', { id: project.id })}>Edit project</a>
		</div>
		<h1>{project.name}</h1>
		{#if project.description}<p class="muted">{project.description}</p>{/if}
	</header>

	{#if tools.length}
		<ul class="tools">
			{#each tools as tool (tool.key)}
				<li>
					<a href={resolve('/projects/[id]/[tool]', { id: project.id, tool: tool.key })}>
						<ToolBadge tool={tool.key} size={44} />
						<h2>{tool.name}</h2>
						<p class="muted">{tool.blurb}</p>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="none muted">
			Every tool is switched off. <a href={resolve('/projects/[id]/settings', { id: project.id })}>
				Pick some tools
			</a> to get started.
		</p>
	{/if}
</article>

<style>
	header {
		text-align: center;
		padding-bottom: 28px;
		border-bottom: 1px solid var(--line);
		margin-bottom: 28px;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 12px;
	}
	h1 {
		font-size: 36px;
	}
	header p {
		max-width: 60ch;
		margin: 10px auto 0;
	}
	.tools {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 16px;
	}
	.tools a {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 8px;
		padding: 24px 18px;
		height: 100%;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		text-decoration: none;
		transition: box-shadow 0.15s;
	}
	.tools a:hover {
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.07);
	}
	.tools h2 {
		font-size: 19px;
	}
	.tools p {
		margin: 0;
		font-size: 14px;
	}
	.none {
		text-align: center;
	}
</style>
