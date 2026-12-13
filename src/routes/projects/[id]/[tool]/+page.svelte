<script lang="ts">
	import { resolve } from '$app/paths';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.tool.name} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>
<div class="panel soon">
	<div class="sketch"><ToolSketch tool={data.tool.key} /></div>
	<h1>{data.tool.name}</h1>
	<p class="muted">{data.tool.blurb}</p>
	<p>This tool isn't built yet.</p>
</div>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	.soon {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: var(--space);
	}
	.sketch {
		width: 160px;
	}
	h1 {
		color: var(--tool);
		font-size: var(--step-2);
	}
	.soon p {
		margin: 0;
	}
</style>
