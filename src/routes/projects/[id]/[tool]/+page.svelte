<script lang="ts">
	import { resolve } from '$app/paths';
	import ToolBadge from '#lib/components/ToolBadge.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.tool.name} · {data.project.name} · Trailhead</title>
</svelte:head>

<p>
	<a class="muted" href={resolve('/projects/[id]', { id: data.project.id })}>
		← {data.project.name}
	</a>
</p>
<div class="panel soon">
	<ToolBadge tool={data.tool.key} size={56} />
	<h1>{data.tool.name}</h1>
	<p class="muted">{data.tool.blurb}</p>
	<p>This tool is on its way.</p>
</div>

<style>
	.soon {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 8px;
	}
	.soon p {
		margin: 0;
	}
</style>
