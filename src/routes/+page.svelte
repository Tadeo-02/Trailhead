<script lang="ts">
	import { resolve } from '$app/paths';
	import DueCheckins from '#lib/components/DueCheckins.svelte';
	import PinButton from '#lib/components/PinButton.svelte';
	import UpcomingTodos from '#lib/components/UpcomingTodos.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const dateLabel = new Intl.DateTimeFormat(undefined, {
		weekday: 'long',
		month: 'long',
		day: 'numeric'
	}).format(new Date());
	const empty = $derived(data.pinned.length === 0 && data.others.length === 0);
</script>

<svelte:head>
	<title>Home · Trailhead</title>
</svelte:head>

<section class="hero">
	<p class="muted">{dateLabel}</p>
	<h1>Home</h1>
</section>

{#if empty}
	<div class="panel welcome">
		<h2>Start your first project</h2>
		<p class="muted">
			A project holds everything for one piece of work: to-dos, messages, docs, a schedule and more.
			Switch on only the tools you need.
		</p>
		<a class="btn primary" href={resolve('/projects/new')}>New project</a>
	</div>
{:else}
	<section>
		<h2>Pinned</h2>
		{#if data.pinned.length}
			<ul class="grid">
				{#each data.pinned as p (p.id)}
					<li class="card">
						<a class="cover" href={resolve('/projects/[id]', { id: p.id })}>
							<h3>{p.name}</h3>
							{#if p.description}<p class="muted">{p.description}</p>{/if}
						</a>
						<div class="foot"><PinButton id={p.id} pinned={p.pinned} /></div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted hint">Pin the projects you're working on most and they'll show up here.</p>
		{/if}
	</section>

	{#if data.dueCheckins.length}
		<div class="upcoming">
			<DueCheckins items={data.dueCheckins} today={data.today} />
		</div>
	{/if}

	<div class="upcoming">
		<UpcomingTodos items={data.upcomingTodos} today={data.today} />
	</div>

	{#if data.others.length}
		<section>
			<h2>All projects</h2>
			<ul class="list">
				{#each data.others as p (p.id)}
					<li>
						<a href={resolve('/projects/[id]', { id: p.id })}>{p.name}</a>
						<PinButton id={p.id} pinned={p.pinned} />
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<style>
	.hero {
		text-align: center;
		margin-bottom: calc(var(--space) * 5);
	}
	.hero p {
		margin: 0 0 4px;
		font-size: var(--step--1);
	}
	section + section {
		margin-top: calc(var(--space) * 5);
	}
	section h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 1.5);
	}
	/* Spacing and heading to match the other Home sections */
	.upcoming {
		margin-top: calc(var(--space) * 5);
	}
	.hint {
		margin: 0;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: calc(var(--space) * 2);
	}
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		min-height: 150px;
	}
	.card:hover {
		border-color: var(--muted);
	}
	.cover {
		flex: 1;
		padding: calc(var(--space) * 2.25) calc(var(--space) * 2.25) var(--space);
		color: var(--text);
		text-decoration: none;
	}
	.cover p {
		margin: var(--space) 0 0;
		font-size: var(--step--1);
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.foot {
		padding: 0 calc(var(--space) * 1.5) calc(var(--space) * 1.25);
	}
	.list {
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
	}
	.list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 16px;
	}
	.list li + li {
		border-top: 1px solid var(--border-soft);
	}
	.list a {
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
	}
	.list a:hover {
		text-decoration: underline;
	}
	.welcome {
		max-width: 520px;
		margin: 0 auto;
		text-align: center;
	}
	.welcome p {
		margin: 10px 0 20px;
	}
</style>
