<script lang="ts">
	// Small hand-drawn marks for the Docs & Files list, in the same rough style as ToolSketch.
	let { kind, label = '' }: { kind: 'folder' | 'doc' | 'file' | 'link'; label?: string } = $props();

	const uid = $props.id();
</script>

<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
	<defs>
		<filter id="rough-{uid}">
			<feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="7" />
			<feDisplacementMap in="SourceGraphic" scale="2.2" />
		</filter>
	</defs>
	<g filter="url(#rough-{uid})">
		{#if kind === 'folder'}
			<path d="M8 18 h16 l5 6 h27 v28 h-48 z" />
			<path d="M8 28 h48" />
		{:else if kind === 'doc'}
			<path d="M14 6 h26 l10 10 v42 h-36 z" />
			<path d="M40 6 v10 h10" />
			<path d="M21 28 l3 -2 l3 2 l3 -2 l3 2 l3 -2 l3 2 l3 -2" />
			<path d="M21 37 l3 -2 l3 2 l3 -2 l3 2 l3 -2 l3 2" />
			<path d="M21 46 l3 -2 l3 2 l3 -2 l3 2" />
		{:else if kind === 'link'}
			<path d="M28 36 l8 -8" />
			<path d="M26 26 l-6 6 a8 8 0 0 0 12 12 l6 -6" />
			<path d="M38 38 l6 -6 a8 8 0 0 0 -12 -12 l-6 6" />
		{:else}
			<path d="M14 6 h26 l10 10 v42 h-36 z" />
			<path d="M40 6 v10 h10" />
		{/if}
	</g>
	{#if kind === 'file' && label}
		<text x="32" y="44" text-anchor="middle">{label}</text>
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
	}
	g {
		fill: none;
		stroke: var(--muted);
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	text {
		fill: var(--tool);
		font: 800 9px var(--font);
		letter-spacing: 0.02em;
	}
</style>
