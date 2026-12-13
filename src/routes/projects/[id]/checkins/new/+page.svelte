<script lang="ts">
	import { resolve } from '$app/paths';
	import QuestionForm from '#lib/components/QuestionForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const tool = $derived(resolve('/projects/[id]/checkins', { id: data.project.id }));
</script>

<svelte:head>
	<title>New check-in · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={tool}>Check-ins</a>
</p>

<h1>New check-in</h1>

<QuestionForm
	action=""
	values={form?.values}
	errors={form?.errors}
	submitLabel="Start asking"
	cancelHref={tool}
/>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	h1 {
		color: var(--tool);
		margin-bottom: calc(var(--space) * 3);
	}
</style>
