<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AddTodoForm from '#lib/components/AddTodoForm.svelte';
	import TodoItem from '#lib/components/TodoItem.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let creatingList = $state(false);
	const listErrors = $derived(form?.createList?.errors);
</script>

<svelte:head>
	<title>To-dos · {data.project.name}</title>
</svelte:head>

<main class="todos">
	<nav class="crumbs">{data.project.name}</nav>
	<header>
		<h1>To-dos</h1>
		<button onclick={() => (creatingList = true)}>+ New list</button>
	</header>

	{#if creatingList || listErrors}
		<form
			class="new-list"
			method="POST"
			action="?/createList"
			use:enhance={() =>
				async ({ result, update }) => {
					await update();
					if (result.type === 'redirect') creatingList = false;
				}}
		>
			<label>
				List name
				<!-- svelte-ignore a11y_autofocus -->
				<input name="name" placeholder="e.g. Launch checklist" autofocus required />
			</label>
			{#if listErrors?.name}<p class="error">{listErrors.name}</p>{/if}
			<label>
				Description <span class="hint">(optional)</span>
				<textarea name="description" rows="2"></textarea>
			</label>
			<div class="actions">
				<button type="submit">Add this list</button>
				<button type="button" class="link" onclick={() => (creatingList = false)}>Cancel</button>
			</div>
		</form>
	{/if}

	{#if data.lists.length === 0 && !creatingList}
		<p class="empty">No lists yet. Make one to start tracking to-dos for this project.</p>
	{/if}

	{#each data.lists as list (list.id)}
		<section class="list" id="list-{list.id}">
			<h2>
				<a
					href={resolve('/projects/[id]/todos/[listId]', { id: data.project.id, listId: list.id })}
				>
					{list.name}
				</a>
				<span class="count">
					{list.completed.length}/{list.open.length + list.completed.length} done
				</span>
			</h2>
			{#if list.description}<p class="description">{list.description}</p>{/if}
			<ul>
				{#each list.open as item (item.id)}
					<TodoItem {item} projectId={data.project.id} today={data.today} />
				{/each}
			</ul>
			<AddTodoForm listId={list.id} submitted={form?.addTodo} />
			{#if list.completed.length > 0}
				<details>
					<summary>{list.completed.length} completed</summary>
					<ul>
						{#each list.completed as item (item.id)}
							<TodoItem {item} projectId={data.project.id} today={data.today} />
						{/each}
					</ul>
				</details>
			{/if}
		</section>
	{/each}
</main>

<style>
	.todos {
		max-width: 46rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 4rem;
		font-family: system-ui, sans-serif;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.crumbs {
		color: #555;
	}
	.new-list {
		display: grid;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid #dde0e5;
		border-radius: 8px;
		margin-bottom: 1.5rem;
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
	.list {
		margin: 1.5rem 0;
		padding-bottom: 1rem;
		border-bottom: 1px solid #eceef1;
	}
	h2 {
		font-size: 1.15rem;
		display: flex;
		gap: 0.6rem;
		align-items: baseline;
		margin-bottom: 0.25rem;
	}
	h2 a {
		color: inherit;
	}
	.count,
	.hint,
	.description,
	.empty,
	summary {
		color: #666;
		font-size: 0.85rem;
		font-weight: normal;
	}
	ul {
		padding: 0;
		margin: 0.25rem 0;
	}
	details {
		margin-top: 0.75rem;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
	}
	.error {
		margin: 0;
		color: #a32116;
	}
</style>
