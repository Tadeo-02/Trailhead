<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AddTodoForm from '#lib/components/AddTodoForm.svelte';
	import TodoItem from '#lib/components/TodoItem.svelte';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let creatingList = $state(false);
	const listErrors = $derived(form?.createList?.errors);
	const showForm = $derived(creatingList || !!listErrors);
</script>

<svelte:head>
	<title>To-dos · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<header>
	<h1>To-dos</h1>
	{#if data.lists.length > 0 && !showForm}
		<button class="btn primary" onclick={() => (creatingList = true)}>New list</button>
	{/if}
</header>

{#if showForm}
	<form
		class="panel new-list"
		method="POST"
		action="?/createList"
		use:enhance={() =>
			async ({ result, update }) => {
				await update();
				if (result.type === 'redirect') creatingList = false;
			}}
	>
		<div class="field">
			<label for="list-name">List name</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="list-name" name="name" placeholder="e.g. Launch checklist" autofocus required />
			{#if listErrors?.name}<p class="error">{listErrors.name}</p>{/if}
		</div>
		<div class="field">
			<label for="list-description">Description <span class="muted">(optional)</span></label>
			<textarea id="list-description" name="description" rows="2"></textarea>
		</div>
		<div class="actions">
			<button class="btn primary" type="submit">Add this list</button>
			<button class="btn" type="button" onclick={() => (creatingList = false)}>Cancel</button>
		</div>
	</form>
{:else if data.lists.length === 0}
	<div class="panel empty">
		<div class="sketch"><ToolSketch tool="todos" /></div>
		<h2>Make your first list</h2>
		<p class="muted">Group to-dos into lists, like a launch checklist or this week's errands.</p>
		<button class="btn primary" onclick={() => (creatingList = true)}>New list</button>
	</div>
{/if}

{#each data.lists as list (list.id)}
	<section class="list" id="list-{list.id}">
		<h2>
			<a href={resolve('/projects/[id]/todos/[listId]', { id: data.project.id, listId: list.id })}>
				{list.name}
			</a>
			<span class="count muted">
				{list.completed.length}/{list.open.length + list.completed.length} done
			</span>
		</h2>
		{#if list.description}<p class="description muted">{list.description}</p>{/if}
		<ul>
			{#each list.open as item (item.id)}
				<TodoItem {item} projectId={data.project.id} today={data.today} />
			{/each}
		</ul>
		<AddTodoForm listId={list.id} submitted={form?.addTodo} />
		{#if list.completed.length > 0}
			<details>
				<summary class="muted">{list.completed.length} completed</summary>
				<ul>
					{#each list.completed as item (item.id)}
						<TodoItem {item} projectId={data.project.id} today={data.today} />
					{/each}
				</ul>
			</details>
		{/if}
	</section>
{/each}

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: calc(var(--space) * 4);
	}
	h1 {
		color: var(--tool);
	}
	.new-list {
		margin-bottom: calc(var(--space) * 4);
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
	.empty {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: var(--space);
	}
	.empty .sketch {
		width: 160px;
	}
	.empty h2 {
		font-size: var(--step-2);
	}
	.empty p {
		margin: 0 0 var(--space);
	}
	.list {
		padding-bottom: calc(var(--space) * 3);
		margin-bottom: calc(var(--space) * 3);
		border-bottom: 1px solid var(--border-soft);
	}
	.list h2 {
		display: flex;
		gap: calc(var(--space) * 1.5);
		align-items: baseline;
		font-size: var(--step-1);
		margin-bottom: 4px;
	}
	.list h2 a {
		color: var(--text);
		text-decoration: none;
	}
	.list h2 a:hover {
		text-decoration: underline;
	}
	.count,
	summary {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.description {
		margin: 0 0 var(--space);
	}
	ul {
		padding: 0;
		margin: var(--space) 0 0;
	}
	details {
		margin-top: calc(var(--space) * 2);
	}
	summary {
		cursor: pointer;
	}
</style>
