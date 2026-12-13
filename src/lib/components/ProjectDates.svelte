<script lang="ts">
	// Start and end date fields for the project forms. They drive the Lineup.
	let {
		startsOn = null,
		endsOn = null,
		errors
	}: {
		startsOn?: string | null;
		endsOn?: string | null;
		errors?: { startsOn?: string; endsOn?: string };
	} = $props();
</script>

<fieldset>
	<legend>Dates <span class="muted">(optional, for the Lineup)</span></legend>
	<div class="pair">
		<div class="field">
			<label for="startsOn">Starts</label>
			<input id="startsOn" name="startsOn" type="date" value={startsOn ?? ''} />
			{#if errors?.startsOn}<p class="error">{errors.startsOn}</p>{/if}
		</div>
		<div class="field">
			<label for="endsOn">Ends</label>
			<input id="endsOn" name="endsOn" type="date" value={endsOn ?? ''} />
			{#if errors?.endsOn}<p class="error">{errors.endsOn}</p>{/if}
		</div>
	</div>
	<p class="hint muted">Leave the end empty for ongoing work.</p>
</fieldset>

<style>
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 calc(var(--space) * 2.5);
	}
	legend {
		padding: 0;
		margin-bottom: var(--space);
		font-weight: 650;
		font-size: var(--step--1);
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: calc(var(--space) * 2);
	}
	.pair .field {
		margin-bottom: var(--space);
	}
	.pair label {
		font-weight: 500;
		color: var(--muted);
	}
	.hint {
		margin: 0;
		font-size: var(--step--1);
	}
</style>
