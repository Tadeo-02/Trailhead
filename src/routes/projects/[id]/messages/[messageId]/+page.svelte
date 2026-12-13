<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Markdown from '#lib/components/Markdown.svelte';
	import MarkdownField from '#lib/components/MarkdownField.svelte';
	import { formatPosted } from '#lib/messages.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const msg = $derived(data.message);
	const board = $derived(resolve('/projects/[id]/messages', { id: data.project.id }));

	let editing = $state<string | null>(null);
	// Bumped after a comment is posted, to clear the comment box.
	let composerKey = $state(0);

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

<section class="comments" aria-labelledby="comments-title">
	<h2 id="comments-title">
		{msg.comments.length === 0
			? 'Comments'
			: `${msg.comments.length} ${msg.comments.length === 1 ? 'comment' : 'comments'}`}
	</h2>

	{#each msg.comments as comment (comment.id)}
		<div class="comment" id="comment-{comment.id}">
			<p class="meta muted">
				{formatPosted(comment.createdAt)}{comment.updatedAt ? ' · edited' : ''}
			</p>
			{#if editing === comment.id || editErrors?.id === comment.id}
				<form
					method="POST"
					action="?/updateComment"
					use:enhance={() =>
						async ({ result, update }) => {
							await update({ reset: false });
							if (result.type === 'success') editing = null;
						}}
				>
					<input type="hidden" name="commentId" value={comment.id} />
					<MarkdownField
						id="edit-{comment.id}"
						label="Edit comment"
						value={comment.body}
						rows={5}
						error={editErrors?.id === comment.id ? editErrors.errors.body : undefined}
					/>
					<div class="row">
						<button class="btn primary" type="submit">Save</button>
						<button class="btn" type="button" onclick={() => (editing = null)}>Cancel</button>
					</div>
				</form>
			{:else}
				<Markdown source={comment.body} />
				<div class="row small">
					<button class="link" onclick={() => (editing = comment.id)}>Edit</button>
					<form
						method="POST"
						action="?/deleteComment"
						use:enhance={({ cancel }) => {
							if (!confirm('Delete this comment?')) cancel();
						}}
					>
						<input type="hidden" name="commentId" value={comment.id} />
						<button class="link danger">Delete</button>
					</form>
				</div>
			{/if}
		</div>
	{/each}

	<form
		class="composer"
		method="POST"
		action="?/addComment"
		use:enhance={() =>
			async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') composerKey++;
			}}
	>
		{#key composerKey}
			<MarkdownField
				id="new-comment"
				label="Add a comment"
				rows={4}
				placeholder="Add a comment…"
				error={addErrors?.body}
			/>
		{/key}
		<button class="btn primary" type="submit">Add this comment</button>
	</form>
</section>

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
	.comments {
		margin-top: calc(var(--space) * 5);
	}
	.comments h2 {
		color: var(--tool);
		font-size: var(--step-1);
		margin-bottom: calc(var(--space) * 2);
	}
	.comment {
		padding: calc(var(--space) * 2) 0;
		border-top: 1px solid var(--border-soft);
	}
	.comment .meta {
		margin: 0 0 var(--space);
	}
	.row {
		display: flex;
		gap: var(--space);
		align-items: center;
	}
	.row.small {
		gap: calc(var(--space) * 2);
		margin-top: var(--space);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--muted);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.link:hover {
		color: var(--text);
		text-decoration: underline;
	}
	.link.danger:hover {
		color: var(--danger);
	}
	.composer {
		margin-top: calc(var(--space) * 2);
		padding-top: calc(var(--space) * 3);
		border-top: 1px solid var(--border-soft);
	}
</style>
