<script lang="ts">
	import { resolve } from '$app/paths';
	import type { UpcomingTodo } from '#lib/server/todos.ts';
	import DueBadge from './DueBadge.svelte';

	let { items, today }: { items: UpcomingTodo[]; today: string } = $props();
</script>

<h2>Coming up</h2>
{#if items.length === 0}
	<p class="muted empty">Nothing overdue and nothing due in the next two weeks.</p>
{:else}
	<ul>
		{#each items as item (item.id)}
			<li>
				<DueBadge dueOn={item.dueOn} {today} />
				<a
					class="title"
					href={resolve('/projects/[id]/todos/items/[todoId]', {
						id: item.projectId,
						todoId: item.id
					})}
				>
					{item.title}
				</a>
				<span class="where muted">
					<a href={resolve('/projects/[id]/todos', { id: item.projectId })}>{item.projectName}</a>
					· {item.listName}
				</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 1.5);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 4px calc(var(--space) * 1.5);
		align-items: baseline;
		padding: 10px 16px;
	}
	li + li {
		border-top: 1px solid var(--border-soft);
	}
	.title {
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
	}
	.title:hover {
		text-decoration: underline;
	}
	.where {
		font-size: var(--step--1);
	}
	.where a {
		color: inherit;
	}
	.empty {
		margin: 0;
	}
</style>
