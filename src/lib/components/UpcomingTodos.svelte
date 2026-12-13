<script lang="ts">
	import { resolve } from '$app/paths';
	import type { UpcomingTodo } from '#lib/server/todos.ts';
	import DueBadge from './DueBadge.svelte';

	let { items, today }: { items: UpcomingTodo[]; today: string } = $props();
</script>

<section class="upcoming" aria-labelledby="upcoming-heading">
	<h2 id="upcoming-heading">Upcoming to-dos</h2>
	{#if items.length === 0}
		<p class="empty">Nothing due in the next two weeks.</p>
	{:else}
		<ul>
			{#each items as item (item.id)}
				<li>
					<DueBadge dueOn={item.dueOn} {today} />
					<a
						href={resolve('/projects/[id]/todos/items/[todoId]', {
							id: item.projectId,
							todoId: item.id
						})}
					>
						{item.title}
					</a>
					<span class="where">
						<a href={resolve('/projects/[id]/todos', { id: item.projectId })}>{item.projectName}</a>
						· {item.listName}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	ul {
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.5rem;
	}
	li {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.6rem;
		align-items: baseline;
	}
	.where {
		font-size: 0.85rem;
		color: #666;
	}
	.where a {
		color: inherit;
	}
	.empty {
		color: #666;
	}
</style>
