<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import ProjectDates from '#lib/components/ProjectDates.svelte';
	import ToolPicker from '#lib/components/ToolPicker.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const project = $derived(data.project);
	const enabled = $derived(project.tools.filter((t) => t.enabled).map((t) => t.key));
	const errors = $derived(form && 'errors' in form ? form.errors : undefined);
	const values = $derived((form && 'values' in form && form.values) || project);
	const saved = $derived(form && 'saved' in form ? form.saved : undefined);
</script>

<svelte:head>
	<title>Edit {project.name} · Trailhead</title>
</svelte:head>

<div class="narrow">
	<p>
		<a class="muted" href={resolve('/projects/[id]', { id: project.id })}>
			{project.name}
		</a>
	</p>

	<section class="panel">
		<h1>Name, description and dates</h1>
		<form
			method="POST"
			action="?/details"
			use:enhance={() =>
				({ update }) =>
					update({ reset: false })}
		>
			<div class="field">
				<label for="name">Name</label>
				<input id="name" name="name" required maxlength="100" value={values.name} />
				{#if errors?.name}<p class="error">{errors.name}</p>{/if}
			</div>
			<div class="field">
				<label for="description">Description <span class="muted">(optional)</span></label>
				<textarea id="description" name="description" rows="3" maxlength="500"
					>{values.description ?? ''}</textarea
				>
				{#if errors?.description}<p class="error">{errors.description}</p>{/if}
			</div>
			<ProjectDates startsOn={values.startsOn} endsOn={values.endsOn} {errors} />
			<button class="btn primary">Save changes</button>
			{#if saved === 'details'}<span class="ok" role="status">Saved</span>{/if}
		</form>
	</section>

	<section class="panel">
		<h2>Tools</h2>
		<p class="muted">
			Switch off what this project doesn't need. Turning a tool off hides it but keeps its content.
		</p>
		<form
			method="POST"
			action="?/tools"
			use:enhance={() =>
				({ update }) =>
					update({ reset: false })}
		>
			<ToolPicker {enabled} order={project.tools.map((t) => t.key)} legend="" />
			<button class="btn primary">Save tools</button>
			{#if saved === 'tools'}<span class="ok" role="status">Saved</span>{/if}
		</form>
	</section>

	<section class="panel">
		<h2>Delete this project</h2>
		<p class="muted">This removes the project and everything in it. It can't be undone.</p>
		<form
			method="POST"
			action="?/delete"
			use:enhance={({ cancel }) => {
				if (!confirm(`Delete "${project.name}" for good?`)) cancel();
			}}
		>
			<button class="btn danger">Delete project</button>
		</form>
	</section>
</div>

<style>
	.narrow {
		max-width: 760px;
		margin: 0 auto;
		display: grid;
		gap: 20px;
	}
	.narrow > p {
		margin: 0;
	}
	h1,
	h2 {
		font-size: var(--step-2);
		margin-bottom: 16px;
	}
	h2 + p {
		margin: -8px 0 16px;
	}
	.ok {
		margin-left: 10px;
		color: var(--success);
		font-weight: 600;
		font-size: var(--step--1);
	}
</style>
