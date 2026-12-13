<script lang="ts">
	import { TOOLS, getTool, type ToolKey } from '#lib/tools.ts';

	let {
		enabled,
		order,
		legend = 'Tools'
	}: {
		enabled: readonly ToolKey[];
		/** The project's tool order; defaults to the catalog order. */
		order?: readonly ToolKey[];
		legend?: string;
	} = $props();

	const tools = $derived(order ? order.map(getTool) : TOOLS);
</script>

<fieldset>
	{#if legend}<legend>{legend}</legend>{:else}<legend class="sr-only">Tools</legend>{/if}
	<ul>
		{#each tools as tool (tool.key)}
			<li>
				<label>
					<input
						type="checkbox"
						name="tools"
						value={tool.key}
						checked={enabled.includes(tool.key)}
					/>
					<span>
						<strong>{tool.name}</strong>
						<small class="muted">{tool.blurb}</small>
					</span>
				</label>
			</li>
		{/each}
	</ul>
</fieldset>

<style>
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 22px;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	legend {
		font-weight: 600;
		font-size: var(--step--1);
		margin-bottom: 8px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 8px;
	}
	label {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--border-soft);
		border-radius: var(--radius-sm);
		cursor: pointer;
		background: var(--bg);
	}
	label:has(input:checked) {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 8%, var(--bg));
	}
	input {
		accent-color: var(--accent);
		margin-top: 4px;
	}
	span {
		display: grid;
	}
	small {
		font-size: var(--step--1);
		line-height: 1.35;
	}
</style>
