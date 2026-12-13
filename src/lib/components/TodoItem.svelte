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
			{#if done}✓{/if}
		</button>
	</form>
	<div class="body">
		<a
			class="title"
			href={resolve('/projects/[id]/todos/items/[todoId]', { id: projectId, todoId: item.id })}
		>
			{item.title}
		</a>
		<span class="meta">
			{#if item.dueOn}<DueBadge dueOn={item.dueOn} {today} {done} />{/if}
			{#if item.notes}<span class="has-notes" title="Has notes">¶</span>{/if}
		</span>
	</div>
</li>

<style>
	.todo {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.35rem 0;
		list-style: none;
	}
	.check {
		width: 1.2rem;
		height: 1.2rem;
		margin-top: 0.15rem;
		border: 2px solid #8a8f98;
		border-radius: 4px;
		background: white;
		color: white;
		font-size: 0.8rem;
		line-height: 1;
		padding: 0;
		cursor: pointer;
	}
	.done .check {
		background: #2f8f4e;
		border-color: #2f8f4e;
	}
	.body {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 0.6rem;
		align-items: baseline;
	}
	.title {
		color: inherit;
		text-decoration: none;
	}
	.title:hover {
		text-decoration: underline;
	}
	.done .title {
		color: #777;
		text-decoration: line-through;
	}
	.meta {
		display: inline-flex;
		gap: 0.4rem;
		align-items: baseline;
		font-size: 0.85rem;
		color: #555;
	}
</style>
