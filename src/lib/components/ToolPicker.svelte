<script lang="ts">
	import { TOOLS, type ToolKey } from '#lib/tools.ts';
	import ToolBadge from './ToolBadge.svelte';

	let { enabled, legend = 'Tools' }: { enabled: readonly ToolKey[]; legend?: string } = $props();
</script>

<fieldset>
	{#if legend}<legend>{legend}</legend>{:else}<legend class="sr-only">Tools</legend>{/if}
	<ul>
		{#each TOOLS as tool (tool.key)}
			<li>
				<label>
					<input
						type="checkbox"
						name="tools"
						value={tool.key}
						checked={enabled.includes(tool.key)}
					/>
					<ToolBadge tool={tool.key} size={30} />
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
		font-size: 14px;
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
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 8px;
		cursor: pointer;
		background: var(--card);
	}
	label:has(input:checked) {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 6%, white);
	}
	input {
		accent-color: var(--accent);
	}
	span {
		display: grid;
	}
	small {
		font-size: 12px;
		line-height: 1.35;
	}
</style>
