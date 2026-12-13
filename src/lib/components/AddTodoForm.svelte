<script lang="ts">
	import { enhance } from '$app/forms';

	interface AddTodoState {
		listId: string;
		errors?: Record<string, string | undefined>;
		values?: Record<string, unknown>;
	}

	let { listId, submitted }: { listId: string; submitted?: AddTodoState | null } = $props();

	const mine = $derived(submitted?.listId === listId ? submitted : undefined);
	const value = (key: string) => {
		const v = mine?.values?.[key];
		return typeof v === 'string' ? v : '';
	};
	let open = $state(false);
</script>

{#if open || mine?.errors}
	<form class="add" method="POST" action="?/addTodo" use:enhance>
		<input type="hidden" name="listId" value={listId} />
		<div class="field">
			<label for="title-{listId}">To-do</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="title-{listId}"
				name="title"
				placeholder="Describe this to-do…"
				value={value('title')}
				autofocus
				required
			/>
			{#if mine?.errors?.title}<p class="error">{mine.errors.title}</p>{/if}
		</div>
		<div class="field due">
			<label for="due-{listId}">Due on</label>
			<input id="due-{listId}" type="date" name="dueOn" value={value('dueOn')} />
			{#if mine?.errors?.dueOn}<p class="error">{mine.errors.dueOn}</p>{/if}
		</div>
		<div class="field">
			<label for="notes-{listId}">Notes</label>
			<textarea
				id="notes-{listId}"
				name="notes"
				rows="2"
				placeholder="Add extra details…"
				value={value('notes')}></textarea>
		</div>
		<div class="actions">
			<button class="btn primary" type="submit">Add this to-do</button>
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
		</div>
	</form>
{:else}
	<button class="add-button" onclick={() => (open = true)}>+ Add a to-do</button>
{/if}

<style>
	.add {
		margin: var(--space) 0 0 calc(var(--space) * 4);
		padding: calc(var(--space) * 2);
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
		background: var(--bg);
	}
	.field.due {
		max-width: 200px;
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
	.add-button {
		margin: 4px 0 0 calc(var(--space) * 4);
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.add-button:hover {
		text-decoration: underline;
	}
</style>
