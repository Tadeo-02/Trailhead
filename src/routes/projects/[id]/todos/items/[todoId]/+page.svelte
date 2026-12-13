<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DueBadge from '#lib/components/DueBadge.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.todo);
	const done = $derived(!!item.completedAt);
	const errors = $derived(form?.update && 'errors' in form.update ? form.update.errors : undefined);
	const saved = $derived(!!form?.update && 'saved' in form.update);
</script>

<svelte:head>
	<title>{item.title} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/todos', { id: data.project.id })}>To-dos</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/todos/[listId]', { id: data.project.id, listId: data.list.id })}>
		{data.list.name}
	</a>
</p>

<div class="panel">
	<div class="status">
		<form method="POST" action="?/toggle" use:enhance>
			<input type="hidden" name="todoId" value={item.id} />
			<input type="hidden" name="completed" value={String(!done)} />
			<button class="btn">{done ? 'Mark not done' : 'Mark done'}</button>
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
		method="POST"
		action="?/update"
		use:enhance={() =>
			async ({ update }) =>
				update({ reset: false })}
	>
		<div class="field">
			<label for="title">To-do</label>
			<input id="title" name="title" value={item.title} required />
			{#if errors?.title}<p class="error">{errors.title}</p>{/if}
		</div>
		<div class="field due">
			<label for="due">Due on</label>
			<input id="due" type="date" name="dueOn" value={item.dueOn ?? ''} />
			{#if errors?.dueOn}<p class="error">{errors.dueOn}</p>{/if}
		</div>
		<div class="field">
			<label for="notes">Notes</label>
			<textarea id="notes" name="notes" rows="6" value={item.notes ?? ''}></textarea>
		</div>
		<div class="actions">
			<button class="btn primary" type="submit">Save changes</button>
			{#if saved}<span class="saved">Saved</span>{/if}
		</div>
	</form>
</div>

<form
	class="danger-zone"
	method="POST"
	action="?/delete"
	use:enhance={({ cancel }) => {
		if (!confirm('Delete this to-do?')) cancel();
	}}
>
	<button class="btn danger">Delete this to-do</button>
</form>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	.status {
		display: flex;
		gap: calc(var(--space) * 1.5);
		align-items: center;
		margin-bottom: calc(var(--space) * 3);
	}
	.done,
	.saved {
		color: var(--success);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.field.due {
		max-width: 200px;
	}
	.actions {
		display: flex;
		gap: calc(var(--space) * 1.5);
		align-items: center;
	}
	.danger-zone {
		margin-top: calc(var(--space) * 4);
	}
</style>
