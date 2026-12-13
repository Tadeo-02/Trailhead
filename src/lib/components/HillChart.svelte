<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		HILL_MAX,
		HILL_MIN,
		HILL_TOP,
		PHASE_LABEL,
		clampPosition,
		hillPath,
		hillPhase,
		hillPoint,
		placeLabels,
		positionAt,
		type Hill,
		type HillGeometry
	} from '#lib/hill.ts';

	// A draggable hill: each to-do list on it is a dot. Drag a dot (or focus it and use the
	// arrow keys) to say how far along the list is; every move is saved to the hill's history.
	let { hill, projectId }: { hill: Hill; projectId: string } = $props();

	const uid = $props.id();
	const g: HillGeometry = { left: 32, right: 608, base: 200, top: 84 };
	const curve = hillPath(g);
	const peak = hillPoint(g, HILL_TOP);
	const LABEL_MAX = 24;
	/** Rough width of one label character in SVG units, for keeping labels apart. */
	const CHAR_WIDTH = 7.4;

	/** Positions being dragged or nudged but not saved yet, by list id. */
	let drafts = $state<Record<string, number>>({});
	let dragging = $state<string | null>(null);
	let saveError = $state('');
	let svg = $state<SVGSVGElement>();
	/** Pending keyboard saves, by list id. Not reactive: nothing renders from it. */
	const timers: Record<string, ReturnType<typeof setTimeout>> = {};

	const dots = $derived(
		hill.lists.map((list) => {
			const position = drafts[list.listId] ?? list.position;
			return { ...list, position, ...hillPoint(g, position) };
		})
	);
	const labelYs = $derived(
		placeLabels(
			dots.map((d) => ({
				x: d.x,
				y: d.y,
				width: short(d.name).length * CHAR_WIDTH,
				anchor: anchor(d.position)
			}))
		)
	);

	function short(name: string): string {
		return name.length > LABEL_MAX ? `${name.slice(0, LABEL_MAX - 1).trimEnd()}…` : name;
	}

	function anchor(position: number): 'start' | 'middle' | 'end' {
		if (position < 12) return 'start';
		if (position > 88) return 'end';
		return 'middle';
	}

	function positionFromPointer(event: PointerEvent): number | undefined {
		const matrix = svg?.getScreenCTM();
		if (!svg || !matrix) return undefined;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		return positionAt(g, point.x);
	}

	async function save(listId: string) {
		const position = drafts[listId];
		if (position === undefined) return;
		const saved = hill.lists.find((l) => l.listId === listId)?.position;
		if (position === saved) {
			delete drafts[listId];
			return;
		}
		const body = new FormData();
		body.set('listId', listId);
		body.set('position', String(position));
		try {
			const response = await fetch('?/hillMove', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await response.text());
			if (result.type !== 'success') throw new Error(result.type);
			saveError = '';
			await invalidateAll();
		} catch {
			saveError = "Couldn't save that move. Try again.";
		}
		// Keep a newer, still-unsaved position if the dot moved again meanwhile.
		if (drafts[listId] === position) delete drafts[listId];
	}

	function saveSoon(listId: string) {
		clearTimeout(timers[listId]);
		timers[listId] = setTimeout(() => void save(listId), 500);
	}

	function onpointerdown(event: PointerEvent, listId: string) {
		if (event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
		(event.currentTarget as SVGGElement).focus();
		dragging = listId;
	}

	function onpointermove(event: PointerEvent, listId: string) {
		if (dragging !== listId) return;
		const position = positionFromPointer(event);
		if (position !== undefined) drafts[listId] = position;
	}

	function onpointerup(listId: string) {
		if (dragging !== listId) return;
		dragging = null;
		void save(listId);
	}

	const STEPS: Record<string, number> = {
		ArrowRight: 1,
		ArrowUp: 1,
		ArrowLeft: -1,
		ArrowDown: -1,
		PageUp: 10,
		PageDown: -10
	};

	function onkeydown(event: KeyboardEvent, listId: string, current: number) {
		let next: number | undefined;
		if (event.key in STEPS) next = current + STEPS[event.key] * (event.shiftKey ? 10 : 1);
		else if (event.key === 'Home') next = HILL_MIN;
		else if (event.key === 'End') next = HILL_MAX;
		if (next === undefined) return;
		event.preventDefault();
		drafts[listId] = clampPosition(next);
		saveSoon(listId);
	}
</script>

<div class="hill">
	<svg
		bind:this={svg}
		viewBox="0 0 640 248"
		role="group"
		aria-label="Hill chart. Drag a list, or focus it and use the arrow keys, to move it."
	>
		<defs>
			<filter id="rough-{uid}">
				<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" />
				<feDisplacementMap in="SourceGraphic" scale="3" />
			</filter>
		</defs>

		<g class="ground" filter="url(#rough-{uid})">
			<path class="curve" d={curve} />
			<line class="baseline" x1={g.left} x2={g.right} y1={g.base} y2={g.base} />
		</g>
		<line class="divider" x1={peak.x} x2={peak.x} y1={peak.y} y2={g.base} />
		<text class="phase" x={hillPoint(g, 25).x} y={g.base + 30}>{PHASE_LABEL.figuring}</text>
		<text class="phase" x={hillPoint(g, 75).x} y={g.base + 30}>{PHASE_LABEL.making}</text>

		{#each dots as dot, i (dot.listId)}
			{@const labelY = labelYs[i]}
			<g
				class="dot"
				class:dragging={dragging === dot.listId}
				role="slider"
				tabindex="0"
				aria-label={dot.name}
				aria-valuemin={HILL_MIN}
				aria-valuemax={HILL_MAX}
				aria-valuenow={dot.position}
				aria-valuetext="{dot.position}, {PHASE_LABEL[hillPhase(dot.position)].toLowerCase()}"
				onpointerdown={(e) => onpointerdown(e, dot.listId)}
				onpointermove={(e) => onpointermove(e, dot.listId)}
				onpointerup={() => onpointerup(dot.listId)}
				onpointercancel={() => onpointerup(dot.listId)}
				onkeydown={(e) => onkeydown(e, dot.listId, dot.position)}
				onblur={() => {
					if (drafts[dot.listId] !== undefined) void save(dot.listId);
				}}
			>
				<title>{dot.name}: {dot.position} · {PHASE_LABEL[hillPhase(dot.position)]}</title>
				{#if labelY < dot.y - 18}
					<line class="leader" x1={dot.x} x2={dot.x} y1={dot.y - 10} y2={labelY + 4} />
				{/if}
				<text class="label" x={dot.x} y={labelY} text-anchor={anchor(dot.position)}>
					{short(dot.name)}
				</text>
				<circle class="hit" cx={dot.x} cy={dot.y} r="20" />
				<circle class="ring" cx={dot.x} cy={dot.y} r="13" />
				<circle class="mark" cx={dot.x} cy={dot.y} r="8" />
			</g>
		{/each}
	</svg>

	{#if saveError}<p class="error" role="alert">{saveError}</p>{/if}

	{#if hill.lists.length === 0}
		<p class="muted empty">
			{#if hill.available.length}
				Put a to-do list on the hill to show how far along it is: uphill while you're still figuring
				out the approach, downhill once it's just doing the work.
			{:else}
				Hill charts track to-do lists.
				<a href={resolve('/projects/[id]/todos', { id: projectId })}>Make a list</a> first.
			{/if}
		</p>
	{:else}
		<ul class="legend">
			{#each dots as dot (dot.listId)}
				<li>
					<a href={resolve('/projects/[id]/todos/[listId]', { id: projectId, listId: dot.listId })}>
						{dot.name}
					</a>
					<span class="muted">
						{PHASE_LABEL[hillPhase(dot.position)]} · {dot.position} · {dot.done}/{dot.total} done
					</span>
					<form method="POST" action="?/hillRemove" use:enhance>
						<input type="hidden" name="listId" value={dot.listId} />
						<button class="link" aria-label="Take {dot.name} off the hill">Take off</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}

	{#if hill.available.length}
		<form class="add" method="POST" action="?/hillAdd" use:enhance>
			<label for="hill-add-{uid}" class="muted">Add a list</label>
			<select id="hill-add-{uid}" name="listId" required>
				{#each hill.available as list (list.id)}
					<option value={list.id}>{list.name}</option>
				{/each}
			</select>
			<button class="btn">Put on the hill</button>
		</form>
	{/if}
</div>

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		user-select: none;
	}
	.ground {
		fill: none;
		stroke: var(--muted);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.baseline {
		stroke: var(--border);
	}
	.divider {
		stroke: var(--border);
		stroke-width: 1;
		stroke-dasharray: 3 5;
	}
	.phase {
		fill: var(--muted);
		font-size: var(--step--1);
		font-weight: 600;
		text-anchor: middle;
	}
	.dot {
		cursor: grab;
		touch-action: none;
		outline: none;
	}
	.dot.dragging {
		cursor: grabbing;
	}
	.hit {
		fill: transparent;
	}
	.ring {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2;
		opacity: 0;
	}
	.dot:focus-visible .ring,
	.dot.dragging .ring {
		opacity: 1;
	}
	.mark {
		fill: var(--accent);
		stroke: var(--surface);
		stroke-width: 2;
	}
	.label {
		fill: var(--text);
		font-size: var(--step--1);
		font-weight: 650;
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 4;
		stroke-linejoin: round;
	}
	.leader {
		stroke: var(--border);
		stroke-width: 1;
	}
	.error {
		margin-top: var(--space);
	}
	.empty {
		margin: calc(var(--space) * 2) 0 0;
		max-width: 60ch;
	}
	.legend {
		list-style: none;
		padding: 0;
		margin: calc(var(--space) * 2) 0 0;
		display: grid;
		gap: 4px;
	}
	.legend li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space);
	}
	.legend a {
		font-weight: 650;
		color: var(--text);
		text-decoration: none;
	}
	.legend a:hover {
		text-decoration: underline;
	}
	.legend .muted {
		font-size: var(--step--1);
	}
	.legend form {
		margin-left: auto;
	}
	.link {
		background: none;
		border: 0;
		padding: 0;
		font: 600 var(--step--1) / 1.4 var(--font);
		color: var(--muted);
		cursor: pointer;
	}
	.link:hover {
		color: var(--danger);
		text-decoration: underline;
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space);
		margin-top: calc(var(--space) * 2);
		font-size: var(--step--1);
	}
	.add select {
		font: inherit;
		color: var(--text);
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: 6px 10px;
	}
</style>
