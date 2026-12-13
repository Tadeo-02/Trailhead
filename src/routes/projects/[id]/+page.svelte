<script lang="ts">
	import { resolve } from '$app/paths';
	import HillChart from '#lib/components/HillChart.svelte';
	import PinButton from '#lib/components/PinButton.svelte';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import { spanLabel } from '#lib/lineup.ts';
	import { localIsoDate } from '#lib/todos.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const project = $derived(data.project);
	const tools = $derived(project.tools.filter((t) => t.enabled));
</script>

<svelte:head>
	<title>{project.name} · Trailhead</title>
</svelte:head>

<header>
	<div>
		<h1>{project.name}</h1>
		{#if project.startsOn}
			<p class="dates">
				<a href={resolve(`/lineup?from=${project.startsOn}`)}>
					{spanLabel({ startsOn: project.startsOn, endsOn: project.endsOn }, localIsoDate())}
				</a>
			</p>
		{/if}
		{#if project.description}<p class="muted">{project.description}</p>{/if}
	</div>
	<div class="actions">
		<PinButton id={project.id} pinned={project.pinned} />
		<a class="btn" href={resolve('/projects/[id]/settings', { id: project.id })}>Edit project</a>
	</div>
</header>

{#if data.hill && (data.hill.lists.length || data.hill.available.length)}
	<section class="panel hill" aria-labelledby="hill-title">
		<div class="hill-head">
			<h2 id="hill-title">Hill chart</h2>
			<a href={resolve('/projects/[id]/hill', { id: project.id })}>History</a>
		</div>
		<HillChart hill={data.hill} projectId={project.id} />
	</section>
{/if}

{#if tools.length}
	<ul class="tools">
		{#each tools as tool (tool.key)}
			<li>
				<a href={resolve('/projects/[id]/[tool]', { id: project.id, tool: tool.key })}>
					<h2>{tool.name}</h2>
					<div class="tile"><ToolSketch tool={tool.key} /></div>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<p class="none muted">
		Every tool is switched off for this project.
		<a href={resolve('/projects/[id]/settings', { id: project.id })}>Choose tools</a>
	</p>
{/if}

<style>
	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: calc(var(--space) * 3);
		margin-bottom: calc(var(--space) * 4);
	}
	header p {
		margin: 6px 0 0;
		max-width: 65ch;
	}
	.dates {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.dates a {
		color: var(--muted);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--space);
		flex: none;
	}
	.tools {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: calc(var(--space) * 4) calc(var(--space) * 2);
	}
	.tools a {
		display: block;
		text-decoration: none;
	}
	.tools h2 {
		font-size: var(--step-1);
		font-weight: 700;
		color: var(--tool);
		margin-bottom: var(--space);
	}
	.tile {
		aspect-ratio: 1;
		padding: 9%;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		transition: border-color 0.15s;
	}
	.tools a:hover .tile {
		border-color: var(--muted);
	}
	.tools a:hover h2 {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.hill {
		margin-bottom: calc(var(--space) * 5);
	}
	.hill-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: calc(var(--space) * 2);
	}
	.hill-head h2 {
		font-size: var(--step-1);
		font-weight: 700;
		color: var(--tool);
	}
	.hill-head a {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.none {
		padding: calc(var(--space) * 6) 0;
	}
	@media (max-width: 760px) {
		.tools {
			grid-template-columns: repeat(2, 1fr);
		}
		header {
			flex-direction: column;
		}
	}
	@media (max-width: 440px) {
		.tools {
			grid-template-columns: 1fr;
		}
	}
</style>
