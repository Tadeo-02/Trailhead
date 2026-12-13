<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DocForm from '#lib/components/DocForm.svelte';
	import DocsCrumbs from '#lib/components/DocsCrumbs.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.item);
	const errors: Partial<Record<string, string>> = $derived(form?.errors ?? {});
	const values = $derived(
		form?.values ?? { title: item.title, body: item.body, url: item.url ?? '' }
	);
	const cancelHref = $derived(
		resolve('/projects/[id]/docs/items/[itemId]', { id: data.project.id, itemId: item.id })
	);
</script>

<svelte:head>
	<title>Edit {item.title} · {data.project.name} · Trailhead</title>
</svelte:head>

<DocsCrumbs project={data.project} path={data.path} />

<h1>Edit {item.kind === 'doc' ? 'doc' : item.kind === 'link' ? 'link' : 'file details'}</h1>

{#if item.kind === 'doc'}
	<DocForm {values} {errors} submitLabel="Save changes" {cancelHref} />
{:else}
	<form
		class="panel"
		method="POST"
		use:enhance={() =>
			async ({ update }) =>
				update({ reset: false })}
	>
		{#if item.kind === 'link'}
			<div class="field">
				<label for="url">Link</label>
				<input id="url" name="url" value={values.url} required />
				{#if errors.url}<p class="error">{errors.url}</p>{/if}
			</div>
		{/if}
		<div class="field">
			<label for="title">Title</label>
			<input id="title" name="title" value={values.title} required={item.kind === 'file'} />
			{#if errors.title}<p class="error">{errors.title}</p>{/if}
		</div>
		<div class="field">
			<label for="body">Note <span class="muted">(optional)</span></label>
			<textarea id="body" name="body" rows="4">{values.body}</textarea>
			{#if errors.body}<p class="error">{errors.body}</p>{/if}
		</div>
		{#if item.kind === 'file'}
			<p class="muted small">File: {item.fileName}</p>
		{/if}
		<div class="actions">
			<button class="btn primary">Save changes</button>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="btn" href={cancelHref}>Cancel</a>
		</div>
	</form>
{/if}

<style>
	h1 {
		color: var(--tool);
		margin-bottom: calc(var(--space) * 3);
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
	.small {
		font-size: var(--step--1);
		margin: 0 0 calc(var(--space) * 2);
	}
</style>
