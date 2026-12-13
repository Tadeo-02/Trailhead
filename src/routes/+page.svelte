<script lang="ts">
	import { resolve } from '$app/paths';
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
		<h2 class="section-title">Pinned</h2>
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

	<UpcomingTodos items={data.upcomingTodos} today={data.today} />

	{#if data.others.length}
		<section>
			<h2 class="section-title">All projects</h2>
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
		margin-bottom: 36px;
	}
	.hero p {
		margin: 0 0 4px;
		font-size: 14px;
	}
	.hero h1 {
		font-size: 40px;
	}
	section + section {
		margin-top: 40px;
	}
	.section-title {
		font-size: 14px;
		font-family: var(--sans);
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
		margin-bottom: 14px;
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
		grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
		gap: 16px;
	}
	.card {
		display: flex;
		flex-direction: column;
		background: var(--card);
		border: 1px solid var(--line);
		border-top: 4px solid var(--accent);
		border-radius: var(--radius);
		min-height: 150px;
		transition:
			box-shadow 0.15s,
			transform 0.15s;
	}
	.card:hover {
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.07);
		transform: translateY(-1px);
	}
	.cover {
		flex: 1;
		padding: 18px 18px 6px;
		text-decoration: none;
	}
	.cover h3 {
		font-size: 20px;
	}
	.cover p {
		margin: 8px 0 0;
		font-size: 14px;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.foot {
		padding: 0 12px 10px;
	}
	.list {
		background: var(--card);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 16px;
	}
	.list li + li {
		border-top: 1px solid var(--line);
	}
	.list a {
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
