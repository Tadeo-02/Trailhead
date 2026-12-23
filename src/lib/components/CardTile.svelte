<script lang="ts">
	import { resolve } from '$app/paths';
	import DueBadge from './DueBadge.svelte';
	import { criteriaList, type DropSide } from '#lib/cards.ts';
	import type { Card } from '#lib/server/db/schema.ts';

	let {
		item,
		projectId,
		today,
		done = false,
		dragging = false,
		drop,
		ondragstart,
		ondragend
	}: {
		/** A card, with its labels and blocked state when shown on the board. */
		item: Card & { labels?: string[]; blocked?: boolean };
		projectId: string;
		today: string;
		done?: boolean;
		dragging?: boolean;
		/** In a list that wraps (Triage), the drop line shows on this side of the card. */
		drop?: DropSide;
		ondragstart: (event: DragEvent) => void;
		ondragend: () => void;
	} = $props();

	const criteria = $derived(criteriaList(item.criteria).length);
</script>

<li
	class="card"
	class:dragging
	class:done
	class:drop-before={drop === 'before'}
	class:drop-after={drop === 'after'}
	draggable="true"
	{ondragstart}
	{ondragend}
>
	<a
		class="title"
		href={resolve('/projects/[id]/cards/items/[cardId]', { id: projectId, cardId: item.id })}
		draggable="false"
	>
		{#if item.storyId}<span class="story-id">{item.storyId}</span>{/if}
		{item.title}
	</a>
	{#if item.notes}<p class="notes muted">{item.notes}</p>{/if}
	{#if item.sideNote}<p class="side-note" title={item.sideNote}>{item.sideNote}</p>{/if}
	{#if item.labels?.length}
		<ul class="labels" aria-label="Labels">
			{#each item.labels as label (label)}<li>{label}</li>{/each}
		</ul>
	{/if}
	{#if item.blocked || item.status || criteria || item.dueOn}
		<div class="meta">
			{#if item.blocked}
				<span class="blocked" title="Waiting on a card that isn't in Done yet">Blocked</span>
			{/if}
			{#if item.status}<span class="status" title={item.status}>{item.status}</span>{/if}
			{#if criteria}
				<span class="criteria muted" title="{criteria} acceptance criteria">{criteria} AC</span>
			{/if}
			{#if item.dueOn}<DueBadge dueOn={item.dueOn} {today} {done} />{/if}
		</div>
	{/if}
</li>

<style>
	.card {
		position: relative;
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
	/* The drop line sits in the gap beside the card, so showing it doesn't move other cards. */
	.card.drop-before::before,
	.card.drop-after::after {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		width: 3px;
		border-radius: 2px;
		background: var(--accent);
	}
	.card.drop-before::before {
		left: calc(var(--space) * -0.5 - 3px);
	}
	.card.drop-after::after {
		right: calc(var(--space) * -0.5 - 3px);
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
	.story-id {
		display: block;
		color: var(--tool);
		font-size: var(--step--1);
		font-weight: 700;
		letter-spacing: 0.02em;
	}
	.side-note {
		margin: 6px 0 0;
		padding-left: var(--space);
		border-left: 2px solid var(--pin);
		font-size: var(--step--1);
		color: var(--muted);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.meta {
		margin-top: var(--space);
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.status {
		font-size: var(--step--1);
		font-weight: 600;
		padding: 1px 10px;
		border-radius: 999px;
		border: 1px solid currentColor;
		color: var(--success);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.done .status {
		color: var(--muted);
	}
	.criteria {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.labels {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: 6px 0 0;
		padding: 0;
		list-style: none;
	}
	.labels li {
		padding: 0 8px;
		border: 1px solid var(--border-soft);
		border-radius: 999px;
		color: var(--muted);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.blocked {
		font-size: var(--step--1);
		font-weight: 600;
		padding: 1px 10px;
		border-radius: 999px;
		border: 1px solid currentColor;
		color: var(--danger);
	}
</style>
