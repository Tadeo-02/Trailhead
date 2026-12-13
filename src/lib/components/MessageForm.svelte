<script lang="ts">
	import { enhance } from '$app/forms';
	import type { MessageCategory } from '#lib/server/db/schema.ts';
	import MarkdownField from './MarkdownField.svelte';

	let {
		action,
		categories,
		values = {},
		errors = {},
		submitLabel,
		cancelHref
	}: {
		action: string;
		categories: MessageCategory[];
		values?: { title?: string; body?: string; categoryId?: string | null };
		errors?: { title?: string; body?: string };
		submitLabel: string;
		cancelHref: string;
	} = $props();
</script>

<form
	class="panel"
	method="POST"
	{action}
	use:enhance={() =>
		async ({ update }) =>
			update({ reset: false })}
>
	<div class="field">
		<label for="title">Title</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			id="title"
			name="title"
			placeholder="Type a title…"
			value={values.title ?? ''}
			autofocus={!values.title}
			required
		/>
		{#if errors.title}<p class="error">{errors.title}</p>{/if}
	</div>

	{#if categories.length > 0}
		<fieldset class="field categories">
			<legend>Category</legend>
			<label class="chip">
				<input type="radio" name="categoryId" value="" checked={!values.categoryId} />
				<span>None</span>
			</label>
			{#each categories as category (category.id)}
				<label class="chip">
					<input
						type="radio"
						name="categoryId"
						value={category.id}
						checked={values.categoryId === category.id}
					/>
					<span>{category.name}</span>
				</label>
			{/each}
		</fieldset>
	{/if}

	<MarkdownField
		id="body"
		label="Message"
		value={values.body ?? ''}
		rows={14}
		placeholder="Write away…"
		error={errors.body}
	/>

	<div class="actions">
		<button class="btn primary" type="submit">{submitLabel}</button>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn" href={cancelHref}>Cancel</a>
	</div>
</form>

<style>
	.categories {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space);
		border: 0;
		padding: 0;
		margin-left: 0;
		margin-right: 0;
	}
	.categories legend {
		font-weight: 650;
		font-size: var(--step--1);
		margin-bottom: 6px;
		padding: 0;
	}
	.chip input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.chip span {
		display: inline-block;
		padding: 5px 12px;
		border: 1px solid var(--border);
		border-radius: 999px;
		font-size: var(--step--1);
		font-weight: 600;
		cursor: pointer;
	}
	.chip span:hover {
		border-color: var(--muted);
	}
	.chip input:checked + span {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-ink);
	}
	.chip input:focus-visible + span {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
</style>
