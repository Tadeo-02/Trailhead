<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DueBadge from '#lib/components/DueBadge.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.todo);
	const done = $derived(!!item.completedAt);
	const errors = $derived(form?.update && 'errors' in form.update ? form.update.errors : undefined);
	const listUrl = $derived(
		resolve('/projects/[id]/todos/[listId]', { id: data.project.id, listId: data.list.id })
	);
</script>

<svelte:head>
	<title>{item.title} · {data.project.name}</title>
</svelte:head>

<main class="item-page">
	<nav class="crumbs">
		{data.project.name} ›
		<a href={resolve('/projects/[id]/todos', { id: data.project.id })}>To-dos</a> ›
		<a href={listUrl}>{data.list.name}</a>
	</nav>

	<div class="status">
		<form method="POST" action="?/toggle" use:enhance>
			<input type="hidden" name="todoId" value={item.id} />
			<input type="hidden" name="completed" value={String(!done)} />
			<button>{done ? 'Mark not done' : 'Mark done'}</button>
		</form>
		{#if done}
			<span class="done">
				Completed {item.completedAt!.toLocaleDateString('en-US', { dateStyle: 'medium' })}
			</span>
		{:else if item.dueOn}
			<DueBadge dueOn={item.dueOn} today={data.today} />
		{/if}
	</div>

	<form
		class="edit"
		method="POST"
		action="?/update"
		use:enhance={() =>
			async ({ update }) =>
				update({ reset: false })}
	>
		<label>
			To-do
			<input name="title" value={item.title} required />
		</label>
		{#if errors?.title}<p class="error">{errors.title}</p>{/if}
		<div class="row">
			<label>
				Due on
				<input type="date" name="dueOn" value={item.dueOn ?? ''} />
			</label>
		</div>
		{#if errors?.dueOn}<p class="error">{errors.dueOn}</p>{/if}
		<label>
			Notes
			<textarea name="notes" rows="6" value={item.notes ?? ''}></textarea>
		</label>
		<div class="actions">
			<button type="submit">Save changes</button>
			{#if form?.update && 'saved' in form.update}<span class="saved">Saved</span>{/if}
		</div>
	</form>

	<form
		class="danger"
		method="POST"
		action="?/delete"
		use:enhance={({ cancel }) => {
			if (!confirm('Delete this to-do?')) cancel();
		}}
	>
		<button class="link">Delete this to-do</button>
	</form>
</main>

<style>
	.item-page {
		max-width: 46rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 4rem;
		font-family: system-ui, sans-serif;
	}
	.crumbs a {
		color: #555;
	}
	.status {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		margin: 1.25rem 0;
	}
	.done {
		color: #2f8f4e;
	}
	.edit {
		display: grid;
		gap: 0.75rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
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
		align-items: center;
	}
	.saved {
		color: #2f8f4e;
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
