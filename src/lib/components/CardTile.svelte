<script lang="ts">
	import { resolve } from '$app/paths';
	import DueBadge from './DueBadge.svelte';
	import type { Card } from '#lib/server/db/schema.ts';

	let {
		item,
		projectId,
		today,
		done = false,
		dragging = false,
		ondragstart,
		ondragend
	}: {
		item: Card;
		projectId: string;
		today: string;
		done?: boolean;
		dragging?: boolean;
		ondragstart: (event: DragEvent) => void;
		ondragend: () => void;
	} = $props();
</script>

<li class="card" class:dragging class:done draggable="true" {ondragstart} {ondragend}>
	<a
		class="title"
		href={resolve('/projects/[id]/cards/items/[cardId]', { id: projectId, cardId: item.id })}
		draggable="false"
	>
		{item.title}
	</a>
	{#if item.notes}<p class="notes muted">{item.notes}</p>{/if}
	{#if item.dueOn}
		<div class="meta"><DueBadge dueOn={item.dueOn} {today} {done} /></div>
	{/if}
</li>

<style>
	.card {
		list-style: none;
		background: var(--surface);
		border: 1px solid var(--border-soft);
		border-radius: var(--radius-sm);
		padding: calc(var(--space) * 1.25) calc(var(--space) * 1.5);
		cursor: grab;
		transition: border-color 120ms;
	}
	.card:hover {
		border-color: var(--muted);
	}
	.card.dragging {
		opacity: 0.4;
	}
	.title {
		display: block;
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.title:hover {
		text-decoration: underline;
	}
	.done .title {
		color: var(--muted);
	}
	.notes {
		margin: 4px 0 0;
		font-size: var(--step--1);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		white-space: pre-line;
	}
	.meta {
		margin-top: var(--space);
	}
</style>
