<script lang="ts">
	import Markdown from './Markdown.svelte';

	let {
		id,
		name = 'body',
		label,
		value = '',
		rows = 10,
		placeholder = '',
		error
	}: {
		id: string;
		name?: string;
		label: string;
		value?: string;
		rows?: number;
		placeholder?: string;
		error?: string;
	} = $props();

	// Seeded from the prop once; the textarea owns the text after that.
	// svelte-ignore state_referenced_locally
	let text = $state(value);
	let previewing = $state(false);
</script>

<div class="field">
	<div class="head">
		<label for={id}>{label}</label>
		<div class="tabs" role="group" aria-label="Editor mode">
			<button type="button" aria-pressed={!previewing} onclick={() => (previewing = false)}>
				Write
			</button>
			<button type="button" aria-pressed={previewing} onclick={() => (previewing = true)}>
				Preview
			</button>
		</div>
	</div>
	<textarea {id} {name} {rows} {placeholder} bind:value={text} hidden={previewing}></textarea>
	{#if previewing}
		<div class="preview">
			{#if text.trim()}<Markdown source={text} />{:else}<p class="muted">
					Nothing to preview.
				</p>{/if}
		</div>
	{/if}
	<p class="hint muted">Markdown works: **bold**, _italic_, # headings, - lists, [links](url).</p>
	{#if error}<p class="error">{error}</p>{/if}
</div>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.tabs {
		display: flex;
		gap: 4px;
	}
	.tabs button {
		padding: 2px 10px;
		border: 1px solid transparent;
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.tabs button:hover {
		color: var(--text);
	}
	.tabs button[aria-pressed='true'] {
		color: var(--text);
		border-color: var(--border);
	}
	textarea {
		resize: vertical;
	}
	.preview {
		min-height: calc(var(--space) * 12);
		padding: 10px 12px;
		border: 1px dashed var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.preview .muted {
		margin: 0;
	}
	.hint {
		margin: 0;
		font-size: var(--step--1);
	}
</style>
