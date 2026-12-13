<script lang="ts">
	import { resolve } from '$app/paths';
	import MessageForm from '#lib/components/MessageForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const board = $derived(resolve('/projects/[id]/messages', { id: data.project.id }));
	const values = $derived(
		form?.values
			? {
					title: form.values.title,
					body: form.values.body,
					categoryId: form.values.categoryId || null
				}
			: { categoryId: data.categoryId }
	);
</script>

<svelte:head>
	<title>New message · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={board}>Message Board</a>
</p>

<h1>New message</h1>

<MessageForm
	action=""
	categories={data.categories}
	{values}
	errors={form?.errors}
	submitLabel="Post this message"
	cancelHref={board}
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
