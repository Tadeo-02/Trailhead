<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AddTodoForm from '#lib/components/AddTodoForm.svelte';
	import TodoItem from '#lib/components/TodoItem.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let editing = $state(false);
	const errors = $derived(
		form?.updateList && 'errors' in form.updateList ? form.updateList.errors : undefined
	);
</script>

<svelte:head>
	<title>{data.list.name} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/todos', { id: data.project.id })}>To-dos</a>
</p>

{#if editing || errors}
	<form
		class="panel edit"
		method="POST"
		action="?/updateList"
		use:enhance={() =>
			async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') editing = false;
			}}
	>
		<div class="field">
			<label for="list-name">Name</label>
			<input id="list-name" name="name" value={data.list.name} required />
			{#if errors?.name}<p class="error">{errors.name}</p>{/if}
		</div>
		<div class="field">
			<label for="list-description">Description</label>
			<textarea
				id="list-description"
				name="description"
				rows="2"
				value={data.list.description ?? ''}></textarea>
		</div>
		<div class="actions">
			<button class="btn primary" type="submit">Save changes</button>
			<button class="btn" type="button" onclick={() => (editing = false)}>Cancel</button>
		</div>
	</form>
{:else}
	<header>
		<h1>{data.list.name}</h1>
		<button class="btn" onclick={() => (editing = true)}>Edit</button>
	</header>
	{#if data.list.description}<p class="description muted">{data.list.description}</p>{/if}
{/if}

<ul>
	{#each data.list.open as item (item.id)}
		<TodoItem {item} projectId={data.project.id} today={data.today} />
	{/each}
</ul>
<AddTodoForm listId={data.list.id} submitted={form?.addTodo} />

{#if data.list.completed.length > 0}
	<h2>Completed</h2>
	<ul>
		{#each data.list.completed as item (item.id)}
			<TodoItem {item} projectId={data.project.id} today={data.today} />
		{/each}
	</ul>
{/if}

<form
	class="danger-zone"
	method="POST"
	action="?/deleteList"
	use:enhance={({ cancel }) => {
		if (!confirm(`Delete "${data.list.name}" and all its to-dos?`)) cancel();
	}}
>
	<button class="btn danger">Delete this list</button>
</form>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		gap: calc(var(--space) * 2);
		align-items: center;
		margin-bottom: var(--space);
	}
	.edit {
		margin-bottom: calc(var(--space) * 3);
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
	.description {
		margin: 0 0 calc(var(--space) * 2);
	}
	ul {
		padding: 0;
		margin: calc(var(--space) * 2) 0 0;
	}
	h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-top: calc(var(--space) * 5);
	}
	.danger-zone {
		margin-top: calc(var(--space) * 6);
		padding-top: calc(var(--space) * 3);
		border-top: 1px solid var(--border-soft);
	}
</style>
