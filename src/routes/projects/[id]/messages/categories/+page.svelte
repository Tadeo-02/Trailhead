<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const board = $derived(resolve('/projects/[id]/messages', { id: data.project.id }));
	const renameError = $derived(form?.rename && 'errors' in form.rename ? form.rename : undefined);
</script>

<svelte:head>
	<title>Categories · Message Board · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={board}>Message Board</a>
</p>

<h1>Categories</h1>
<p class="intro muted">
	Tag messages so you can filter the board. Deleting a category keeps its messages.
</p>

<div class="panel">
	{#if data.categories.length > 0}
		<ul>
			{#each data.categories as category (category.id)}
				<li>
					<form
						class="rename"
						method="POST"
						action="?/rename"
						use:enhance={() =>
							async ({ update }) =>
								update({ reset: false })}
					>
						<input type="hidden" name="categoryId" value={category.id} />
						<div class="field">
							<label class="sr-only" for="cat-{category.id}">Name</label>
							<input id="cat-{category.id}" name="name" value={category.name} required />
							{#if renameError?.id === category.id}
								<p class="error">{renameError.errors.name}</p>
							{/if}
						</div>
						<button class="btn">Rename</button>
						{#if form?.rename && 'saved' in form.rename && form.rename.id === category.id}
							<span class="saved">Saved</span>
						{/if}
					</form>
					<form
						method="POST"
						action="?/delete"
						use:enhance={({ cancel }) => {
							if (!confirm(`Delete "${category.name}"? Its messages stay on the board.`)) cancel();
						}}
					>
						<input type="hidden" name="categoryId" value={category.id} />
						<button class="btn danger">Delete</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="muted none">No categories yet.</p>
	{/if}

	<form class="add" method="POST" action="?/create" use:enhance>
		<div class="field">
			<label for="new-category">New category</label>
			<input id="new-category" name="name" placeholder="e.g. Decision" required />
			{#if form?.create && 'errors' in form.create}
				<p class="error">{form.create.errors.name}</p>
			{/if}
		</div>
		<button class="btn primary" type="submit">Add category</button>
	</form>
</div>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	h1 {
		color: var(--tool);
	}
	.intro {
		margin: var(--space) 0 calc(var(--space) * 3);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0 0 calc(var(--space) * 3);
	}
	li {
		display: flex;
		gap: var(--space);
		align-items: center;
		padding: var(--space) 0;
		border-bottom: 1px solid var(--border-soft);
	}
	form.rename,
	form.add {
		display: flex;
		gap: var(--space);
		align-items: flex-end;
		flex: 1;
	}
	form.rename {
		align-items: center;
	}
	.field {
		flex: 1;
		max-width: 320px;
		margin: 0;
	}
	.none {
		margin: 0 0 calc(var(--space) * 3);
	}
	.saved {
		color: var(--success);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	form.add .btn {
		margin-bottom: 4px;
	}
</style>
