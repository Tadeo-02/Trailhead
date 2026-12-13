<script lang="ts">
	import { enhance } from '$app/forms';
	import MarkdownField from './MarkdownField.svelte';

	let {
		values = {},
		errors = {},
		submitLabel,
		cancelHref
	}: {
		values?: { title?: string; body?: string };
		errors?: { title?: string; body?: string };
		submitLabel: string;
		cancelHref: string;
	} = $props();
</script>

<form
	class="panel"
	method="POST"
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
			placeholder="Name this doc…"
			value={values.title ?? ''}
			autofocus={!values.title}
			required
		/>
		{#if errors.title}<p class="error">{errors.title}</p>{/if}
	</div>

	<MarkdownField
		id="body"
		label="Doc"
		value={values.body ?? ''}
		rows={20}
		placeholder="Start writing…"
		error={errors.body}
	/>

	<div class="actions">
		<button class="btn primary" type="submit">{submitLabel}</button>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn" href={cancelHref}>Cancel</a>
	</div>
</form>

<style>
	.actions {
		display: flex;
		gap: var(--space);
	}
</style>
