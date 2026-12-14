<script lang="ts">
	import type { ToolKey } from '#lib/tools.ts';

	// Hand-drawn previews of each tool, drawn as wobbly strokes in a 200×200 box.
	let { tool }: { tool: ToolKey } = $props();

	const uid = $props.id();

	/** A scribbled line of "text": a tight zigzag from (x, y), w wide. */
	function scribble(x: number, y: number, w: number, h = 5): string {
		let d = `M${x} ${y}`;
		for (let i = 1, cx = x; cx < x + w; i++) {
			cx = Math.min(x + w, x + i * 5);
			d += ` L${cx} ${y + (i % 2 ? -h : h) * 0.6}`;
		}
		return d;
	}

	/** The same, going down instead of across (for card columns). */
	function scribbleDown(x: number, y: number, h: number): string {
		let d = `M${x} ${y}`;
		for (let i = 1, cy = y; cy < y + h; i++) {
			cy = Math.min(y + h, y + i * 5);
			d += ` L${x + (i % 2 ? -3 : 3)} ${cy}`;
		}
		return d;
	}

	const rows = [0, 1, 2, 3, 4, 5];
</script>

<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
	<defs>
		<filter id="rough-{uid}">
			<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
			<feDisplacementMap in="SourceGraphic" scale="4" />
		</filter>
	</defs>
	<g filter="url(#rough-{uid})">
		{#if tool === 'todos'}
			<path d={scribble(30, 28, 120, 6)} />
			{#each rows as i (i)}
				<rect x="30" y={48 + i * 22} width="13" height="13" rx="3" />
				<path d={scribble(52, 55 + i * 22, [90, 70, 50, 85, 40, 75][i])} />
			{/each}
		{:else if tool === 'messages'}
			<circle cx="38" cy="32" r="9" class="fill" />
			<path d={scribble(56, 32, 100, 6)} />
			<path d={scribble(30, 62, 140)} />
			<path d={scribble(30, 78, 70)} />
			<path d="M30 100 Q100 96 170 100 M30 114 Q100 110 160 114 M30 128 Q100 124 150 128" />
			<circle cx="40" cy="156" r="8" class="fill" />
			<path d={scribble(56, 156, 70)} />
			<circle cx="40" cy="180" r="8" class="fill" />
			<path d={scribble(56, 180, 90)} />
		{:else if tool === 'chat'}
			<path d="M28 30 h90 a8 8 0 0 1 8 8 v16 a8 8 0 0 1 -8 8 h-80 l-10 9 z" />
			<path d={scribble(38, 46, 74)} />
			<path d="M172 84 h-90 a8 8 0 0 0 -8 8 v16 a8 8 0 0 0 8 8 h80 l10 9 z" />
			<path d={scribble(88, 100, 74)} />
			<path d="M28 138 h70 a8 8 0 0 1 8 8 v16 a8 8 0 0 1 -8 8 h-60 l-10 9 z" />
			<path d={scribble(38, 154, 54)} />
		{:else if tool === 'docs'}
			{#each [0, 1, 2, 3, 4] as i (i)}
				<path
					d={i === 3
						? `M30 ${30 + i * 34} h10 l4 4 h16 v20 h-30 z`
						: `M32 ${28 + i * 34} h20 l6 6 v20 h-26 z`}
				/>
				<path d={scribble(72, 38 + i * 34, [80, 60, 95, 50, 70][i])} />
			{/each}
		{:else if tool === 'schedule'}
			<path d={scribble(70, 22, 60, 5)} />
			<rect x="26" y="38" width="148" height="96" rx="4" />
			{#each [1, 2, 3, 4, 5, 6] as c (c)}
				<path d="M{26 + c * 21} 38 v96" />
			{/each}
			{#each [1, 2, 3] as r (r)}
				<path d="M26 {38 + r * 24} h148" />
			{/each}
			<rect x="26" y="150" width="22" height="16" rx="3" class="fill" />
			<path d={scribble(58, 158, 70)} />
			<rect x="26" y="174" width="22" height="16" rx="3" class="fill" />
			<path d={scribble(58, 182, 90)} />
		{:else if tool === 'checkins'}
			<path d={scribble(28, 32, 120, 7)} />
			<path d={scribble(28, 54, 70, 7)} />
			<path d="M118 44 q0 -10 10 -10 q10 0 10 9 q0 7 -9 10 v7 M129 70 v1" />
			<circle cx="36" cy="98" r="9" class="fill" />
			<path d="M58 88 h108 v90 h-104 q-6 0 -6 -6 z" />
			<path d={scribble(72, 108, 70)} />
			<path d={scribble(72, 126, 54)} />
			<path d={scribble(72, 144, 64)} />
			<path d={scribble(72, 162, 30)} />
		{:else if tool === 'cards'}
			<rect x="24" y="22" width="152" height="22" rx="11" />
			{#each [0, 1, 2, 3, 4, 5] as c (c)}
				<rect
					x={26 + c * 25}
					y="54"
					width="20"
					height={[126, 132, 120, 128, 122, 130][c]}
					rx="10"
				/>
				<path d={scribbleDown(36 + c * 25, 64, [40, 60, 70, 34, 50, 62][c])} />
			{/each}
		{:else if tool === 'history'}
			<path d="M28 22 h52 l12 12 l-12 12 h-52 z" />
			<path d={scribble(104, 34, 62, 6)} />
			<path d="M44 46 v20 M44 82 v18 M44 116 v18 M44 150 v18" />
			<path d="M51 139 Q68 137 71 130 M71 120 Q68 113 51 111" />
			<circle cx="74" cy="125" r="6" />
			{#each [0, 1, 2, 3] as i (i)}
				<circle cx="44" cy={74 + i * 34} r="8" class={i === 0 ? 'fill' : ''} />
				<path d={scribble(i === 1 || i === 2 ? 94 : 66, 74 + i * 34, [100, 70, 64, 88][i])} />
			{/each}
		{/if}
	</g>
</svg>

<style>
	svg {
		width: 100%;
		height: 100%;
		display: block;
	}
	g {
		fill: none;
		stroke: var(--sketch);
		stroke-width: 4.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.fill {
		fill: var(--sketch);
	}
</style>
