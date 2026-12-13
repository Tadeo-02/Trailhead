<script lang="ts">
	import { resolve } from '$app/paths';
	import HillChart from '#lib/components/HillChart.svelte';
	import { describeMove } from '#lib/hill.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const dayFormat = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});
	const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

	/** Moves grouped by calendar day, newest day first. */
	const days = $derived.by(() => {
		const groups: { day: string; moves: typeof data.history }[] = [];
		for (const move of data.history) {
			const day = dayFormat.format(move.movedAt);
			if (groups.at(-1)?.day !== day) groups.push({ day, moves: [] });
			groups.at(-1)!.moves.push(move);
		}
		return groups;
	});
</script>

<svelte:head>
	<title>Hill chart · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<h1>Hill chart</h1>

<section class="panel">
	<HillChart hill={data.hill} projectId={data.project.id} />
</section>

<section class="history" aria-labelledby="history-title">
	<h2 id="history-title">History</h2>
	{#if days.length === 0}
		<p class="muted">No moves yet. Every time a list moves on the hill, it shows up here.</p>
	{/if}
	{#each days as group (group.day)}
		<h3 class="muted">{group.day}</h3>
		<ul>
			{#each group.moves as move (move.id)}
				<li>
					<time datetime={move.movedAt.toISOString()} class="muted">
						{timeFormat.format(move.movedAt)}
					</time>
					<span>
						<a
							href={resolve('/projects/[id]/todos/[listId]', {
								id: data.project.id,
								listId: move.listId
							})}
						>
							{move.listName}
						</a>
						{describeMove(move.from, move.to)}
					</span>
				</li>
			{/each}
		</ul>
	{/each}
</section>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	h1 {
		color: var(--tool);
		margin-bottom: calc(var(--space) * 3);
	}
	.history {
		margin-top: calc(var(--space) * 5);
	}
	.history h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 2);
	}
	h3 {
		font-size: var(--step--1);
		font-weight: 600;
		margin: calc(var(--space) * 2) 0 var(--space);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		border-left: 1px solid var(--border-soft);
	}
	li {
		display: flex;
		gap: calc(var(--space) * 2);
		padding: 4px 0 4px calc(var(--space) * 2);
	}
	time {
		flex: none;
		width: 72px;
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
		padding-top: 2px;
	}
	li a {
		font-weight: 650;
		color: var(--text);
		text-decoration: none;
	}
	li a:hover {
		text-decoration: underline;
	}
</style>
