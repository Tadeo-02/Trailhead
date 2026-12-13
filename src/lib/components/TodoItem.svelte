<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { Todo } from '#lib/server/db/schema.ts';
	import DueBadge from './DueBadge.svelte';

	let { item, projectId, today }: { item: Todo; projectId: string; today: string } = $props();

	const done = $derived(!!item.completedAt);
</script>

<li class="todo" class:done>
	<form method="POST" action="?/toggle" use:enhance>
		<input type="hidden" name="todoId" value={item.id} />
		<input type="hidden" name="completed" value={String(!done)} />
		<button
			class="check"
			aria-label={done ? `Mark "${item.title}" not done` : `Mark "${item.title}" done`}
			aria-pressed={done}
		>
			{#if done}
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
			{/if}
		</button>
	</form>
	<div class="body">
		<a
			class="title"
			href={resolve('/projects/[id]/todos/items/[todoId]', { id: projectId, todoId: item.id })}
		>
			{item.title}
		</a>
		{#if item.dueOn}<DueBadge dueOn={item.dueOn} {today} {done} />{/if}
		{#if item.notes}<span class="notes muted" title="Has notes">Notes</span>{/if}
	</div>
</li>

<style>
	.todo {
		display: flex;
		gap: calc(var(--space) * 1.5);
		align-items: flex-start;
		padding: 6px 0;
		list-style: none;
	}
	form {
		display: contents;
	}
	.check {
		flex: none;
		width: 20px;
		height: 20px;
		margin-top: 2px;
		padding: 0;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		cursor: pointer;
	}
	.check:hover {
		border-color: var(--muted);
	}
	.check svg {
		width: 100%;
		height: 100%;
		fill: none;
		stroke: var(--accent-ink);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.done .check {
		background: var(--accent);
		border-color: var(--accent);
	}
	.body {
		display: flex;
		flex-wrap: wrap;
		gap: 4px calc(var(--space) * 1.25);
		align-items: baseline;
	}
	.title {
		color: var(--text);
		text-decoration: none;
	}
	.title:hover {
		text-decoration: underline;
	}
	.done .title {
		color: var(--muted);
		text-decoration: line-through;
	}
	.notes {
		font-size: var(--step--1);
	}
</style>
