<script lang="ts">
	// A thread of Markdown comments with edit, delete and a box for a new one. The page
	// provides the actions addComment, updateComment and deleteComment (with a commentId).
	import { enhance } from '$app/forms';
	import Markdown from './Markdown.svelte';
	import MarkdownField from './MarkdownField.svelte';
	import { formatPosted } from '#lib/messages.ts';

	let {
		comments,
		addError,
		editError
	}: {
		comments: { id: string; body: string; createdAt: Date; updatedAt: Date | null }[];
		/** The new comment's error, after a failed addComment. */
		addError?: string;
		/** The comment that failed to save, with its error. */
		editError?: { id: string; body?: string };
	} = $props();

	let editing = $state<string | null>(null);
	// Bumped after a comment is posted, to clear the comment box.
	let composerKey = $state(0);
</script>

<section class="comments" aria-labelledby="comments-title">
	<h2 id="comments-title">
		{comments.length === 0
			? 'Comments'
			: `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`}
	</h2>

	{#each comments as comment (comment.id)}
		<div class="comment" id="comment-{comment.id}">
			<p class="meta muted">
				{formatPosted(comment.createdAt)}{comment.updatedAt ? ' · edited' : ''}
			</p>
			{#if editing === comment.id || editError?.id === comment.id}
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
						error={editError?.id === comment.id ? editError.body : undefined}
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
				error={addError}
			/>
		{/key}
		<button class="btn primary" type="submit">Add this comment</button>
	</form>
</section>

<style>
	.meta {
		margin: 6px 0 0;
		font-size: var(--step--1);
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
