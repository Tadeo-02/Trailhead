<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import ProjectDates from '#lib/components/ProjectDates.svelte';
	import ToolPicker from '#lib/components/ToolPicker.svelte';
	import { TOOL_KEYS } from '#lib/tools.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>New project · Trailhead</title>
</svelte:head>

<div class="panel narrow">
	<h1>Make a new project</h1>
	<form method="POST" use:enhance>
		<div class="field">
			<label for="name">Name</label>
			<input
				id="name"
				name="name"
				required
				maxlength="100"
				placeholder="e.g. Kitchen renovation"
				value={form?.values?.name ?? ''}
			/>
			{#if form?.errors?.name}<p class="error">{form.errors.name}</p>{/if}
		</div>
		<div class="field">
			<label for="description">Description <span class="muted">(optional)</span></label>
			<textarea id="description" name="description" rows="3" maxlength="500"
				>{form?.values?.description ?? ''}</textarea
			>
			{#if form?.errors?.description}<p class="error">{form.errors.description}</p>{/if}
		</div>
		<ProjectDates
			startsOn={form?.values?.startsOn}
			endsOn={form?.values?.endsOn}
			errors={form?.errors}
		/>
		<ToolPicker enabled={form?.tools ?? TOOL_KEYS} />
		<div class="actions">
			<button class="btn primary">Create project</button>
			<a class="btn" href={resolve('/')}>Cancel</a>
		</div>
	</form>
</div>

<style>
	.narrow {
		max-width: 680px;
		margin: 0 auto;
	}
	h1 {
		margin-bottom: 24px;
	}
	.actions {
		display: flex;
		gap: 10px;
	}
</style>
