<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DueBadge from '#lib/components/DueBadge.svelte';
	import { cardLabel, criteriaList, criterionLabel } from '#lib/cards.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.card);
	const errors = $derived(form?.update && 'errors' in form.update ? form.update.errors : undefined);
	const saved = $derived(!!form?.update && 'saved' in form.update);
	const moved = $derived(!!form?.move);
	const criteria = $derived(criteriaList(item.criteria));
</script>

<svelte:head>
	<title>{cardLabel(item)} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/cards', { id: data.project.id })}>Card Table</a>
</p>

<div class="panel">
	<form class="status" method="POST" action="?/move" use:enhance>
		<label for="column">In column</label>
		<select id="column" name="columnId" value={data.column.id}>
			{#each data.columns as column (column.id)}
				<option value={column.id}>{column.name}</option>
			{/each}
		</select>
		<button class="btn" type="submit">Move</button>
		{#if moved}<span class="saved">Moved</span>{/if}
		{#if item.dueOn}
			<DueBadge dueOn={item.dueOn} today={data.today} done={data.column.kind === 'done'} />
		{/if}
	</form>

	<form
		method="POST"
		action="?/update"
		use:enhance={() =>
			async ({ update }) =>
				update({ reset: false })}
	>
		<div class="row">
			<div class="field story-id">
				<label for="storyId">Story id</label>
				<input id="storyId" name="storyId" value={item.storyId ?? ''} placeholder="HU-01" />
				{#if errors?.storyId}<p class="error">{errors.storyId}</p>{/if}
			</div>
			<div class="field grow">
				<label for="title">Card</label>
				<input id="title" name="title" value={item.title} required />
				{#if errors?.title}<p class="error">{errors.title}</p>{/if}
			</div>
		</div>
		<div class="row">
			<div class="field grow">
				<label for="status">Status note</label>
				<input
					id="status"
					name="status"
					value={item.status ?? ''}
					placeholder="A word or two on where it stands"
				/>
				{#if errors?.status}<p class="error">{errors.status}</p>{/if}
			</div>
			<div class="field due">
				<label for="due">Due on</label>
				<input id="due" type="date" name="dueOn" value={item.dueOn ?? ''} />
				{#if errors?.dueOn}<p class="error">{errors.dueOn}</p>{/if}
			</div>
		</div>
		<div class="field">
			<label for="notes">Notes</label>
			<textarea
				id="notes"
				name="notes"
				rows="5"
				value={item.notes ?? ''}
				placeholder="For a user story: As a…, I want…, so that…"></textarea>
		</div>
		<div class="field">
			<label for="criteria">Acceptance criteria</label>
			<textarea
				id="criteria"
				name="criteria"
				rows="5"
				value={criteria.join('\n')}
				aria-describedby="criteria-hint"></textarea>
			<p id="criteria-hint" class="hint muted">
				One per line. They're numbered AC-1, AC-2… for you.
			</p>
			{#if criteria.length > 0}
				<ol class="criteria">
					{#each criteria as criterion, i (i)}
						<li><strong>{criterionLabel(i)}</strong> {criterion}</li>
					{/each}
				</ol>
			{/if}
		</div>
		<div class="field">
			<label for="sideNote">Side note</label>
			<textarea
				id="sideNote"
				name="sideNote"
				rows="2"
				value={item.sideNote ?? ''}
				placeholder="A caveat, a link, a question for later"></textarea>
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
		if (!confirm('Delete this card?')) cancel();
	}}
>
	<button class="btn danger">Delete this card</button>
</form>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	.status {
		display: flex;
		flex-wrap: wrap;
		gap: calc(var(--space) * 1.5);
		align-items: center;
		margin-bottom: calc(var(--space) * 3);
	}
	.status label {
		font-weight: 650;
		font-size: var(--step--1);
	}
	select {
		font: inherit;
		color: var(--text);
		padding: 6px 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.saved {
		color: var(--success);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0 calc(var(--space) * 2);
	}
	.grow {
		flex: 1 1 240px;
	}
	.field.story-id {
		flex: 0 0 120px;
	}
	.field.due {
		flex: 0 0 180px;
	}
	.hint {
		margin: 4px 0 0;
		font-size: var(--step--1);
	}
	.criteria {
		list-style: none;
		margin: var(--space) 0 0;
		padding: 0;
		display: grid;
		gap: 4px;
		font-size: var(--step--1);
	}
	.criteria strong {
		color: var(--tool);
		margin-right: 4px;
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
