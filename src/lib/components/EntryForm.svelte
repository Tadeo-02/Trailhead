<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Snippet } from 'svelte';
	import type { EntryKind } from '#lib/schedule.ts';

	interface Values {
		kind?: EntryKind;
		title?: string;
		notes?: string | null;
		startsOn?: string;
		endsOn?: string | null;
		startTime?: string | null;
		endTime?: string | null;
	}

	let {
		action,
		values = {},
		errors,
		submitLabel,
		resetOnSave = true,
		actions
	}: {
		action: string;
		values?: Values;
		errors?: Record<string, string | undefined>;
		submitLabel: string;
		resetOnSave?: boolean;
		/** Extra buttons next to the submit button. */
		actions?: Snippet;
	} = $props();

	// The form owns this after the first render; a re-render with new values resets it.
	// svelte-ignore state_referenced_locally
	let kind = $state<EntryKind>(values.kind ?? 'event');
	const id = $props.id();
</script>

<form
	method="POST"
	{action}
	use:enhance={() =>
		async ({ update }) =>
			update({ reset: resetOnSave })}
>
	<fieldset class="kind">
		<legend class="sr-only">Kind</legend>
		<label class:on={kind === 'event'}>
			<input type="radio" name="kind" value="event" bind:group={kind} /> Event
		</label>
		<label class:on={kind === 'milestone'}>
			<input type="radio" name="kind" value="milestone" bind:group={kind} /> Milestone
		</label>
	</fieldset>

	<div class="field">
		<label for="{id}-title">{kind === 'milestone' ? 'Milestone' : 'Event'}</label>
		<input
			id="{id}-title"
			name="title"
			value={values.title ?? ''}
			placeholder={kind === 'milestone' ? 'e.g. Beta ships' : 'e.g. Design review'}
			required
		/>
		{#if errors?.title}<p class="error">{errors.title}</p>{/if}
	</div>

	<div class="row">
		<div class="field">
			<label for="{id}-starts">{kind === 'milestone' ? 'On' : 'Starts on'}</label>
			<input id="{id}-starts" type="date" name="startsOn" value={values.startsOn ?? ''} required />
			{#if errors?.startsOn}<p class="error">{errors.startsOn}</p>{/if}
		</div>
		{#if kind === 'event'}
			<div class="field">
				<label for="{id}-ends">Ends on <span class="muted">(optional)</span></label>
				<input id="{id}-ends" type="date" name="endsOn" value={values.endsOn ?? ''} />
				{#if errors?.endsOn}<p class="error">{errors.endsOn}</p>{/if}
			</div>
		{/if}
	</div>

	{#if kind === 'event'}
		<div class="row">
			<div class="field">
				<label for="{id}-from">From <span class="muted">(blank for all day)</span></label>
				<input id="{id}-from" type="time" name="startTime" value={values.startTime ?? ''} />
				{#if errors?.startTime}<p class="error">{errors.startTime}</p>{/if}
			</div>
			<div class="field">
				<label for="{id}-to">To</label>
				<input id="{id}-to" type="time" name="endTime" value={values.endTime ?? ''} />
				{#if errors?.endTime}<p class="error">{errors.endTime}</p>{/if}
			</div>
		</div>
	{/if}

	<div class="field">
		<label for="{id}-notes">Notes <span class="muted">(optional)</span></label>
		<textarea id="{id}-notes" name="notes" rows="3" value={values.notes ?? ''}></textarea>
	</div>

	<div class="actions">
		<button class="btn primary" type="submit">{submitLabel}</button>
		{@render actions?.()}
	</div>
</form>

<style>
	.kind {
		display: flex;
		gap: var(--space);
		border: 0;
		padding: 0;
		margin: 0 0 calc(var(--space) * 2.5);
	}
	.kind label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 14px;
		border: 1px solid var(--border);
		border-radius: 999px;
		font-size: var(--step--1);
		font-weight: 600;
		cursor: pointer;
	}
	.kind label:hover {
		border-color: var(--muted);
	}
	.kind label.on {
		border-color: var(--accent);
		color: var(--accent);
	}
	.kind input {
		accent-color: var(--accent);
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 200px));
		gap: calc(var(--space) * 2);
	}
	.actions {
		display: flex;
		gap: calc(var(--space) * 1.5);
		align-items: center;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
