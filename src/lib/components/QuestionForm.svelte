<script lang="ts">
	import { enhance } from '$app/forms';
	import { WEEKDAYS, type Cadence } from '#lib/checkins.ts';

	let {
		action,
		values = {},
		errors = {},
		submitLabel,
		cancelHref
	}: {
		action: string;
		values?: { prompt?: string; cadence?: string; weekday?: number | string };
		errors?: { prompt?: string; cadence?: string; weekday?: string };
		submitLabel: string;
		cancelHref: string;
	} = $props();

	const CHOICES: { value: Cadence; label: string }[] = [
		{ value: 'daily', label: 'Every day' },
		{ value: 'weekdays', label: 'Every weekday' },
		{ value: 'weekly', label: 'Once a week' },
		{ value: 'biweekly', label: 'Every other week' }
	];

	// The form owns these after the first render.
	// svelte-ignore state_referenced_locally
	let cadence = $state(values.cadence || 'weekdays');
	// svelte-ignore state_referenced_locally
	let weekday = $state(String(values.weekday ?? 1));
	const picksDay = $derived(cadence === 'weekly' || cadence === 'biweekly');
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
		<label for="prompt">Question</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			id="prompt"
			name="prompt"
			placeholder="e.g. What did you work on today?"
			value={values.prompt ?? ''}
			autofocus={!values.prompt}
			required
		/>
		{#if errors.prompt}<p class="error">{errors.prompt}</p>{/if}
	</div>

	<fieldset class="field chips">
		<legend>How often</legend>
		{#each CHOICES as choice (choice.value)}
			<label class="chip">
				<input type="radio" name="cadence" value={choice.value} bind:group={cadence} />
				<span>{choice.label}</span>
			</label>
		{/each}
		{#if errors.cadence}<p class="error">{errors.cadence}</p>{/if}
	</fieldset>

	{#if picksDay}
		<fieldset class="field chips">
			<legend>On</legend>
			{#each WEEKDAYS as name, i (name)}
				<label class="chip">
					<input type="radio" name="weekday" value={String(i)} bind:group={weekday} />
					<span><abbr title={name}>{name.slice(0, 3)}</abbr></span>
				</label>
			{/each}
			{#if errors.weekday}<p class="error">{errors.weekday}</p>{/if}
		</fieldset>
	{:else}
		<input type="hidden" name="weekday" value={weekday} />
	{/if}

	<p class="muted hint">
		It shows up on Home each time it's asked, until you answer. Missed days don't pile up: only the
		latest one waits.
	</p>

	<div class="actions">
		<button class="btn primary" type="submit">{submitLabel}</button>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn" href={cancelHref}>Cancel</a>
	</div>
</form>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space);
		border: 0;
		padding: 0;
		margin-left: 0;
		margin-right: 0;
	}
	.chips legend {
		font-weight: 650;
		font-size: var(--step--1);
		margin-bottom: 6px;
		padding: 0;
	}
	.chips .error {
		flex-basis: 100%;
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
	.chip abbr {
		text-decoration: none;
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
	.hint {
		margin: 0 0 calc(var(--space) * 2.5);
		font-size: var(--step--1);
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
</style>
