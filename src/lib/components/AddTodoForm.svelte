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
		<label>
			<span class="sr">To-do</span>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				name="title"
				placeholder="Describe this to-do…"
				value={value('title')}
				autofocus
				required
			/>
		</label>
		{#if mine?.errors?.title}<p class="error">{mine.errors.title}</p>{/if}
		<div class="row">
			<label>
				Due on
				<input type="date" name="dueOn" value={value('dueOn')} />
			</label>
		</div>
		{#if mine?.errors?.dueOn}<p class="error">{mine.errors.dueOn}</p>{/if}
		<label>
			Notes
			<textarea name="notes" rows="2" placeholder="Add extra details…" value={value('notes')}
			></textarea>
		</label>
		<div class="actions">
			<button type="submit">Add this to-do</button>
			<button type="button" class="link" onclick={() => (open = false)}>Cancel</button>
		</div>
	</form>
{:else}
	<button class="link add-button" onclick={() => (open = true)}>+ Add a to-do</button>
{/if}

<style>
	.add {
		display: grid;
		gap: 0.5rem;
		margin: 0.5rem 0 0 1.8rem;
		padding: 0.75rem;
		border: 1px solid #dde0e5;
		border-radius: 8px;
		background: #fafbfc;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	label {
		display: grid;
		gap: 0.2rem;
		font-size: 0.85rem;
		color: #444;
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
	.add-button {
		margin-left: 1.8rem;
	}
	.error {
		margin: 0;
		color: #a32116;
		font-size: 0.85rem;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
