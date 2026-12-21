<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import CommentThread from '#lib/components/CommentThread.svelte';
	import Markdown from '#lib/components/Markdown.svelte';
	import { formatPosted } from '#lib/messages.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const msg = $derived(data.message);
	const board = $derived(resolve('/projects/[id]/messages', { id: data.project.id }));

	const addErrors = $derived(
		form?.addComment && 'errors' in form.addComment ? form.addComment.errors : undefined
	);
	const editErrors = $derived(
		form?.updateComment && 'errors' in form.updateComment ? form.updateComment : undefined
	);
</script>

<svelte:head>
	<title>{msg.title} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={board}>Message Board</a>
</p>

<article class="panel">
	<header>
		{#if msg.category}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="category" href="{board}?category={msg.category.id}">{msg.category.name}</a>
		{/if}
		<h1>{msg.title}</h1>
		<p class="meta muted">
			Posted {formatPosted(msg.createdAt)}{msg.updatedAt
				? ` · edited ${formatPosted(msg.updatedAt)}`
				: ''}
		</p>
	</header>
	{#if msg.body}
		<Markdown source={msg.body} />
	{/if}
	<div class="message-actions">
		<a
			class="btn"
			href={resolve('/projects/[id]/messages/[messageId]/edit', {
				id: data.project.id,
				messageId: msg.id
			})}
		>
			Edit
		</a>
		<form
			method="POST"
			action="?/delete"
			use:enhance={({ cancel }) => {
				if (!confirm('Delete this message and its comments?')) cancel();
			}}
		>
			<button class="btn danger">Delete</button>
		</form>
	</div>
</article>

<CommentThread
	comments={msg.comments}
	addError={addErrors?.body}
	editError={editErrors && { id: editErrors.id, body: editErrors.errors.body }}
/>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		margin-bottom: calc(var(--space) * 3);
	}
	.category {
		display: inline-block;
		margin-bottom: var(--space);
		padding: 1px 8px;
		border: 1px solid var(--border);
		border-radius: 999px;
		color: var(--tool);
		font-size: var(--step--1);
		font-weight: 650;
		text-decoration: none;
	}
	.category:hover {
		border-color: var(--muted);
	}
	h1 {
		font-size: var(--step-3);
	}
	.meta {
		margin: 6px 0 0;
		font-size: var(--step--1);
	}
	.message-actions {
		display: flex;
		gap: var(--space);
		margin-top: calc(var(--space) * 4);
		padding-top: calc(var(--space) * 2);
		border-top: 1px solid var(--border-soft);
	}
</style>
