<script lang="ts">
	import { flip } from 'svelte/animate';
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import HillChart from '#lib/components/HillChart.svelte';
	import PinButton from '#lib/components/PinButton.svelte';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import { hillPlacementOf } from '#lib/hill.ts';
	import { spanLabel } from '#lib/lineup.ts';
	import { localIsoDate } from '#lib/todos.ts';
	import type { ToolKey } from '#lib/tools.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const project = $derived(data.project);
	const tools = $derived(project.tools.filter((t) => t.enabled));

	// Arrange mode lives in the URL (?arrange) so it works without JavaScript too.
	const arranging = $derived(page.url.searchParams.has('arrange'));
	const projectHref = $derived(resolve('/projects/[id]', { id: project.id }));

	// The hill chart sits above the tools, below them, or is hidden (set in arrange mode).
	const placement = $derived(hillPlacementOf(project.hillPlacement));
	const hillHasContent = $derived(
		!!data.hill && (data.hill.lists.length > 0 || data.hill.available.length > 0)
	);
	let hillForm = $state<HTMLFormElement>();

	// The order on screen. Dragging rewrites it live; saved data resets it.
	let order = $derived(tools.map((t) => t.key));
	const shown = $derived(order.map((key) => tools.find((t) => t.key === key)!).filter(Boolean));

	let dragging = $state<ToolKey | null>(null);
	let dragStart: ToolKey[] = [];
	let reorderForm = $state<HTMLFormElement>();
	let announcement = $state('');

	function announce(key: string, keys: readonly string[]) {
		const name = tools.find((t) => t.key === key)?.name ?? 'Tool';
		announcement = `${name} moved to position ${keys.indexOf(key) + 1} of ${keys.length}.`;
	}

	function onDragStart(event: DragEvent, key: ToolKey) {
		dragging = key;
		dragStart = [...order];
		event.dataTransfer?.setData('text/plain', key);
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	function onDragOver(event: DragEvent, over: ToolKey) {
		if (!dragging) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		if (over === dragging) return;
		const next = order.filter((k) => k !== dragging);
		const at = next.indexOf(over);
		// Land after the tile when coming from before it, so it swaps places either way.
		const after = order.indexOf(dragging) < order.indexOf(over);
		next.splice(after ? at + 1 : at, 0, dragging);
		order = next;
	}

	async function onDragEnd() {
		const key = dragging;
		dragging = null;
		if (!key || order.join() === dragStart.join()) return;
		announce(key, order);
		await tick();
		reorderForm?.requestSubmit();
	}

	// Keep focus on the button that was pressed after its tile moves.
	function moveEnhance({ formData }: { formData: FormData }) {
		const [key, dir] = (formData.get('move') as string).split(':');
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			announce(key, order);
			await tick();
			const other = dir === 'earlier' ? 'later' : 'earlier';
			const target = document.getElementById(`move-${key}-${dir}`) as HTMLButtonElement | null;
			(target && !target.disabled
				? target
				: document.getElementById(`move-${key}-${other}`)
			)?.focus();
		};
	}

	// The hill chart jumps to its new place, so keep focus on its buttons.
	function placeEnhance() {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			await tick();
			hillForm?.querySelector('button')?.focus();
		};
	}
</script>

<svelte:head>
	<title>{project.name} · Trailhead</title>
</svelte:head>

<header>
	<div>
		<h1>{project.name}</h1>
		{#if project.startsOn}
			<p class="dates">
				<a href={resolve(`/lineup?from=${project.startsOn}`)}>
					{spanLabel({ startsOn: project.startsOn, endsOn: project.endsOn }, localIsoDate())}
				</a>
			</p>
		{/if}
		{#if project.description}<p class="muted">{project.description}</p>{/if}
	</div>
	<div class="actions">
		<PinButton id={project.id} pinned={project.pinned} />
		{#if tools.length > 1 || hillHasContent}
			{#if arranging}
				<a class="btn primary" href={projectHref}>Done arranging</a>
			{:else}
				<a class="btn" href={resolve('/projects/[id]?arrange', { id: project.id })}>
					Arrange tools
				</a>
			{/if}
		{/if}
		<a class="btn" href={resolve('/projects/[id]/settings', { id: project.id })}>Edit project</a>
	</div>
</header>

{#snippet hillButtons()}
	<form
		method="POST"
		action="?arrange&/placeHill"
		use:enhance={placeEnhance}
		bind:this={hillForm}
		class="hill-place"
	>
		{#if placement !== 'top'}
			<button class="btn" name="placement" value="top">
				{placement === 'hidden' ? 'Show above tools' : 'Move above tools'}
			</button>
		{/if}
		{#if placement !== 'bottom'}
			<button class="btn" name="placement" value="bottom">
				{placement === 'hidden' ? 'Show below tools' : 'Move below tools'}
			</button>
		{/if}
		{#if placement !== 'hidden'}
			<button class="btn" name="placement" value="hidden">Hide</button>
		{/if}
	</form>
{/snippet}

{#snippet hillSection()}
	{#if hillHasContent && data.hill && placement !== 'hidden'}
		<section class="panel hill {placement}" class:arranging aria-labelledby="hill-title">
			<div class="hill-head">
				<h2 id="hill-title">Hill chart</h2>
				{#if arranging}
					{@render hillButtons()}
				{:else}
					<a href={resolve('/projects/[id]/hill', { id: project.id })}>History</a>
				{/if}
			</div>
			<HillChart hill={data.hill} projectId={project.id} />
		</section>
	{:else if hillHasContent && arranging}
		<section class="panel hill hidden-hill" aria-labelledby="hill-title">
			<div class="hill-head">
				<h2 id="hill-title">Hill chart</h2>
				{@render hillButtons()}
			</div>
			<p class="muted">Hidden on this page. Its lists and history are kept.</p>
		</section>
	{/if}
{/snippet}

{#if placement !== 'bottom'}{@render hillSection()}{/if}

{#if tools.length}
	{#if arranging}
		<p class="hint muted">
			Drag the tiles into the order you want, or use the arrows.
			{#if hillHasContent}The hill chart's buttons move or hide it.{/if}
			It saves as you go.
		</p>
	{/if}
	<!-- Tiles can be dragged in and out of arrange mode, so the save form is always here. -->
	<form
		method="POST"
		action={arranging ? '?arrange&/reorder' : '?/reorder'}
		bind:this={reorderForm}
		use:enhance={() =>
			({ update }) =>
				update({ reset: false })}
		hidden
	>
		{#each order as key (key)}<input type="hidden" name="order" value={key} />{/each}
	</form>
	<ul class="tools" class:arranging>
		{#each shown as tool, i (tool.key)}
			<li
				animate:flip={{ duration: 150 }}
				class:dragging={dragging === tool.key}
				draggable="true"
				ondragstart={(e) => onDragStart(e, tool.key)}
				ondragover={(e) => onDragOver(e, tool.key)}
				ondrop={(e) => e.preventDefault()}
				ondragend={onDragEnd}
			>
				{#if arranging}
					<div class="arrange-head">
						<h2>{tool.name}</h2>
						<form method="POST" action="?arrange&/move" use:enhance={moveEnhance} class="moves">
							<button
								id="move-{tool.key}-earlier"
								name="move"
								value="{tool.key}:earlier"
								disabled={i === 0}
								aria-label="Move {tool.name} earlier"
								title="Move earlier"
							>
								←
							</button>
							<button
								id="move-{tool.key}-later"
								name="move"
								value="{tool.key}:later"
								disabled={i === shown.length - 1}
								aria-label="Move {tool.name} later"
								title="Move later"
							>
								→
							</button>
						</form>
					</div>
					<div class="tile"><ToolSketch tool={tool.key} /></div>
				{:else}
					<a href={resolve('/projects/[id]/[tool]', { id: project.id, tool: tool.key })}>
						<h2>{tool.name}</h2>
						<div class="tile"><ToolSketch tool={tool.key} /></div>
					</a>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
{:else}
	<p class="none muted">
		Every tool is switched off for this project.
		<a href={resolve('/projects/[id]/settings', { id: project.id })}>Choose tools</a>
	</p>
{/if}

{#if placement === 'bottom'}{@render hillSection()}{/if}

<style>
	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: calc(var(--space) * 3);
		margin-bottom: calc(var(--space) * 4);
	}
	header p {
		margin: 6px 0 0;
		max-width: 65ch;
	}
	.dates {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.dates a {
		color: var(--muted);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--space);
		flex: none;
	}
	.tools {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: calc(var(--space) * 4) calc(var(--space) * 2);
	}
	.tools a {
		display: block;
		text-decoration: none;
	}
	.tools h2 {
		font-size: var(--step-1);
		font-weight: 700;
		color: var(--tool);
		margin-bottom: var(--space);
	}
	.tile {
		aspect-ratio: 1;
		padding: 9%;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		transition: border-color 0.15s;
	}
	.tools a:hover .tile {
		border-color: var(--muted);
	}
	.tools a:hover h2 {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.hint {
		font-size: var(--step--1);
		margin: calc(var(--space) * -2) 0 calc(var(--space) * 3);
	}
	.arranging li {
		cursor: grab;
	}
	.arranging li.dragging {
		opacity: 0.4;
	}
	.arranging .tile {
		border-style: dashed;
		border-color: var(--muted);
	}
	.arrange-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space);
	}
	.moves {
		display: flex;
		gap: 4px;
	}
	.moves button {
		width: 28px;
		height: 28px;
		display: grid;
		place-items: center;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: transparent;
		color: var(--text);
		font: 600 var(--step--1) / 1 var(--font);
		cursor: pointer;
	}
	.moves button:hover:not(:disabled) {
		border-color: var(--muted);
		background: var(--surface-raised);
	}
	.moves button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.hill {
		margin-bottom: calc(var(--space) * 5);
	}
	.hill.bottom {
		margin: calc(var(--space) * 5) 0 0;
	}
	.hill.arranging,
	.hidden-hill {
		border-style: dashed;
		border-color: var(--muted);
	}
	.hidden-hill p {
		margin: 0;
	}
	.hill-place {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space);
	}
	.hill-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space);
		margin-bottom: calc(var(--space) * 2);
	}
	.hill-head h2 {
		font-size: var(--step-1);
		font-weight: 700;
		color: var(--tool);
	}
	.hill-head a {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.none {
		padding: calc(var(--space) * 6) 0;
	}
	@media (max-width: 760px) {
		.tools {
			grid-template-columns: repeat(2, 1fr);
		}
		header {
			flex-direction: column;
		}
	}
	@media (max-width: 440px) {
		.tools {
			grid-template-columns: 1fr;
		}
	}
</style>
