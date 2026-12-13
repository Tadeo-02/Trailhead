<script lang="ts">
	import type { ToolKey } from '#lib/tools.ts';

	let { tool, size = 36 }: { tool: ToolKey; size?: number } = $props();

	const look: Record<ToolKey, { glyph: string; hue: number }> = {
		todos: { glyph: '✓', hue: 150 },
		messages: { glyph: '¶', hue: 25 },
		chat: { glyph: '“', hue: 200 },
		docs: { glyph: '▤', hue: 45 },
		schedule: { glyph: '◷', hue: 0 },
		checkins: { glyph: '?', hue: 270 },
		cards: { glyph: '▥', hue: 225 }
	};
</script>

<span
	class="badge"
	aria-hidden="true"
	style:--hue={look[tool].hue}
	style:width="{size}px"
	style:height="{size}px"
	style:font-size="{size * 0.5}px"
>
	{look[tool].glyph}
</span>

<style>
	.badge {
		display: inline-grid;
		place-items: center;
		flex: none;
		border-radius: 9px;
		background: hsl(var(--hue) 55% 93%);
		color: hsl(var(--hue) 45% 32%);
		font-weight: 700;
	}
</style>
