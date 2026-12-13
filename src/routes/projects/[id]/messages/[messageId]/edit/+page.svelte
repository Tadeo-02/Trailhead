<script lang="ts">
	import { resolve } from '$app/paths';
	import MessageForm from '#lib/components/MessageForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const msg = $derived(data.message);
	const href = $derived(
		resolve('/projects/[id]/messages/[messageId]', { id: data.project.id, messageId: msg.id })
	);
	const values = $derived(
		form?.values
			? {
					title: form.values.title,
					body: form.values.body,
					categoryId: form.values.categoryId || null
				}
			: { title: msg.title, body: msg.body, categoryId: msg.categoryId }
	);
</script>

<svelte:head>
	<title>Edit {msg.title} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/messages', { id: data.project.id })}>Message Board</a>
	<span class="muted">›</span>
	<a {href}>{msg.title}</a>
</p>

<h1>Edit message</h1>

<MessageForm
	action=""
	categories={data.categories}
	{values}
	errors={form?.errors}
	submitLabel="Save changes"
	cancelHref={href}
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
