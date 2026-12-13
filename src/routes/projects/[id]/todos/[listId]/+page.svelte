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
	const base = $derived(resolve('/projects/[id]/todos', { id: data.project.id }));
</script>

<svelte:head>
	<title>{data.list.name} · {data.project.name}</title>
</svelte:head>

<main class="list-page">
	<nav class="crumbs">
		{data.project.name} ›
		<a href={base}>To-dos</a>
	</nav>

	{#if editing || errors}
		<form
			class="edit"
			method="POST"
			action="?/updateList"
			use:enhance={() =>
				async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'success') editing = false;
				}}
		>
			<label>
				Name
				<input name="name" value={data.list.name} required />
			</label>
			{#if errors?.name}<p class="error">{errors.name}</p>{/if}
			<label>
				Description
				<textarea name="description" rows="2" value={data.list.description ?? ''}></textarea>
			</label>
			<div class="actions">
				<button type="submit">Save changes</button>
				<button type="button" class="link" onclick={() => (editing = false)}>Cancel</button>
			</div>
		</form>
	{:else}
		<header>
			<h1>{data.list.name}</h1>
			<button class="link" onclick={() => (editing = true)}>Edit</button>
		</header>
		{#if data.list.description}<p class="description">{data.list.description}</p>{/if}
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
		class="danger"
		method="POST"
		action="?/deleteList"
		use:enhance={({ cancel }) => {
			if (!confirm(`Delete "${data.list.name}" and all its to-dos?`)) cancel();
		}}
	>
		<button class="link">Delete this list</button>
	</form>
</main>

<style>
	.list-page {
		max-width: 46rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 4rem;
		font-family: system-ui, sans-serif;
	}
	.crumbs a {
		color: #555;
	}
	header {
		display: flex;
		gap: 1rem;
		align-items: baseline;
	}
	.edit {
		display: grid;
		gap: 0.5rem;
		margin: 1rem 0;
	}
	label {
		display: grid;
		gap: 0.2rem;
	}
	input,
	textarea {
		font: inherit;
		padding: 0.35rem 0.5rem;
		border: 1px solid #c8ccd3;
		border-radius: 6px;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
	}
	.description {
		color: #555;
	}
	ul {
		padding: 0;
	}
	h2 {
		font-size: 1rem;
		color: #666;
		margin-top: 2rem;
	}
	.danger {
		margin-top: 3rem;
	}
	.danger button {
		color: #a32116;
	}
	.error {
		margin: 0;
		color: #a32116;
	}
</style>
