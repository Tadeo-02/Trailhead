<script lang="ts">
	import { resolve } from '$app/paths';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import { excerpt, formatPosted } from '#lib/messages.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const board = $derived(resolve('/projects/[id]/messages', { id: data.project.id }));
	const filtered = $derived(!!data.category);
	const newHref = $derived(resolve('/projects/[id]/messages/new', { id: data.project.id }));
</script>

<svelte:head>
	<title>Message Board · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<header>
	<h1>Message Board</h1>
	<div class="actions">
		<a class="btn" href={resolve('/projects/[id]/messages/categories', { id: data.project.id })}>
			Categories
		</a>
		{#if data.messages.length > 0 || filtered}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="btn primary" href="{newHref}{data.category ? `?category=${data.category.id}` : ''}">
				New message
			</a>
		{/if}
	</div>
</header>

{#if data.categories.length > 0 && (data.messages.length > 0 || filtered)}
	<nav class="filters" aria-label="Filter by category">
		<a href={board} aria-current={!filtered ? 'page' : undefined}>All</a>
		{#each data.categories as category (category.id)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a
				href="{board}?category={category.id}"
				aria-current={data.category?.id === category.id ? 'page' : undefined}
			>
				{category.name}
			</a>
		{/each}
	</nav>
{/if}

{#if data.messages.length > 0}
	<ul class="messages">
		{#each data.messages as msg (msg.id)}
			<li>
				<a
					href={resolve('/projects/[id]/messages/[messageId]', {
						id: data.project.id,
						messageId: msg.id
					})}
				>
					<h2>
						{#if msg.category}<span class="category">{msg.category.name}</span>{/if}
						{msg.title}
					</h2>
					{#if msg.body}<p class="excerpt muted">{excerpt(msg.body)}</p>{/if}
					<p class="meta muted">
						Posted {formatPosted(msg.createdAt)}
						{#if msg.commentCount > 0}
							· {msg.commentCount}
							{msg.commentCount === 1 ? 'comment' : 'comments'}, latest {formatPosted(
								msg.lastActivityAt
							)}
						{/if}
					</p>
				</a>
			</li>
		{/each}
	</ul>
{:else if filtered}
	<p class="muted">No messages in {data.category?.name} yet. <a href={board}>See all</a></p>
{:else}
	<div class="panel empty">
		<div class="sketch"><ToolSketch tool="messages" /></div>
		<h2>Post the first message</h2>
		<p class="muted">
			Use the board for announcements, pitches and longer thoughts you want to keep.
		</p>
		<div class="actions">
			<a class="btn primary" href={resolve('/projects/[id]/messages/new', { id: data.project.id })}>
				New message
			</a>
			{#if data.categories.length === 0}
				<form method="POST" action="?/starterCategories">
					<button class="btn">Add starter categories</button>
				</form>
			{/if}
		</div>
	</div>
{/if}

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 3);
	}
	h1 {
		color: var(--tool);
	}
	.actions {
		display: flex;
		gap: var(--space);
		align-items: center;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space);
		margin-bottom: calc(var(--space) * 3);
	}
	.filters a {
		padding: 4px 12px;
		border: 1px solid var(--border-soft);
		border-radius: 999px;
		color: var(--muted);
		font-size: var(--step--1);
		font-weight: 600;
		text-decoration: none;
	}
	.filters a:hover {
		border-color: var(--muted);
		color: var(--text);
	}
	.filters a[aria-current='page'] {
		border-color: var(--text);
		color: var(--text);
	}
	.messages {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--border-soft);
	}
	.messages li {
		border-bottom: 1px solid var(--border-soft);
	}
	.messages a {
		display: block;
		padding: calc(var(--space) * 2.5) 0;
		color: inherit;
		text-decoration: none;
	}
	.messages a:hover h2 {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.messages h2 {
		font-size: var(--step-1);
	}
	.category {
		margin-right: 6px;
		padding: 1px 8px;
		border: 1px solid var(--border);
		border-radius: 999px;
		color: var(--tool);
		font-size: var(--step--1);
		font-weight: 650;
		vertical-align: 2px;
	}
	.excerpt {
		margin: 6px 0 0;
	}
	.meta {
		margin: 6px 0 0;
		font-size: var(--step--1);
	}
	.empty {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: var(--space);
	}
	.empty .sketch {
		width: 160px;
	}
	.empty p {
		margin: 0 0 var(--space);
		max-width: 46ch;
	}
</style>
