<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import EntryForm from '#lib/components/EntryForm.svelte';
	import { formatDay, formatTime } from '#lib/schedule.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const entry = $derived(data.entry);
	const errors = $derived(form?.update && 'errors' in form.update ? form.update.errors : undefined);
	const values = $derived(
		form?.update && 'values' in form.update ? (form.update.values as Record<string, string>) : entry
	);
	const saved = $derived(!!form?.update && 'saved' in form.update);
	const whenLabel = $derived.by(() => {
		let label = entry.kind === 'milestone' ? 'Milestone · ' : '';
		label += formatDay(entry.startsOn, data.today);
		if (entry.endsOn) label += ` – ${formatDay(entry.endsOn, data.today)}`;
		if (!entry.startTime) return `${label} · All day`;
		label += ` · ${formatTime(entry.startTime)}`;
		return entry.endTime ? `${label}–${formatTime(entry.endTime)}` : label;
	});
	const noun = $derived(entry.kind === 'milestone' ? 'milestone' : 'event');
	const scheduleHref = $derived(
		resolve(`/projects/[id]/schedule?month=${entry.startsOn.slice(0, 7)}`, { id: data.project.id })
	);
</script>

<svelte:head>
	<title>{entry.title} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={scheduleHref}>Schedule</a>
</p>

<div class="panel">
	<p class="when">
		{#if entry.kind === 'milestone'}<span class="diamond" aria-hidden="true"></span>{/if}
		{whenLabel}
	</p>
	{#key entry.updatedAt}
		<EntryForm action="?/update" {values} {errors} submitLabel="Save changes" resetOnSave={false}>
			{#snippet actions()}
				{#if saved}<span class="saved">Saved</span>{/if}
			{/snippet}
		</EntryForm>
	{/key}
</div>

<form
	class="danger-zone"
	method="POST"
	action="?/delete"
	use:enhance={({ cancel }) => {
		if (!confirm(`Delete this ${noun}?`)) cancel();
	}}
>
	<button class="btn danger">Delete this {noun}</button>
</form>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	.when {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 0 calc(var(--space) * 3);
		color: var(--tool);
		font-weight: 650;
	}
	.diamond {
		display: inline-block;
		width: 9px;
		height: 9px;
		background: var(--tool);
		transform: rotate(45deg);
	}
	.saved {
		color: var(--success);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.danger-zone {
		margin-top: calc(var(--space) * 4);
	}
</style>
