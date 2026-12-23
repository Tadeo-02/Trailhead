<script lang="ts">
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CardTile from '#lib/components/CardTile.svelte';
	import { dropMark, moveId, wrapDropAt, type DropSpot } from '#lib/cards.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Column = (typeof data.columns)[number];
	/** How a column lays out its cards: a list top to bottom, rows that wrap, or folded away. */
	type Layout = 'list' | 'wrap' | 'folded';

	// A card dropped on a folded strip goes to the bottom; the server clamps this to the end.
	const BOTTOM = Number.MAX_SAFE_INTEGER;

	// The board as shown. It follows the server, but a drop rearranges it right away.
	let columns = $derived(data.columns);
	// The layout only changes how columns are shown; their kinds and data order stay as they are.
	const triage = $derived(columns.find((c) => c.kind === 'triage'));
	const custom = $derived(columns.filter((c) => c.kind === 'custom'));
	// Strips on the right: Done first, then Not now.
	const strips = $derived(
		(['done', 'not_now'] as const).flatMap((kind) => columns.filter((c) => c.kind === kind))
	);

	let adding = $state<string | null>(null);
	let renaming = $state<string | null>(null);
	let creatingColumn = $state(false);
	// Strips start folded and aren't remembered across reloads. Cards can still be dropped on them.
	let openStrips = $state<Record<string, boolean>>({});

	let dragged = $state<string | null>(null);
	let dropAt = $state<({ columnId: string } & DropSpot) | null>(null);
	let moveFailed = $state(false);

	const boardHref = $derived(resolve('/projects/[id]/cards', { id: data.project.id }));
	const columnErrors = $derived(
		form?.createColumn && 'errors' in form.createColumn ? form.createColumn.errors : undefined
	);
	const addErrors = $derived(form?.addCard && 'errors' in form.addCard ? form.addCard : undefined);
	const renameErrors = $derived(
		form?.renameColumn && 'errors' in form.renameColumn ? form.renameColumn : undefined
	);

	/** Where the drop line shows in Triage, whose cards wrap onto rows. */
	const triageMark = $derived(
		triage && dropAt?.columnId === triage.id
			? dropMark(
					triage.cards.filter((c) => c.id !== dragged).map((c) => c.id),
					dropAt
				)
			: null
	);

	function onDragStart(event: DragEvent, cardId: string) {
		dragged = cardId;
		moveFailed = false;
		event.dataTransfer?.setData('text/plain', cardId);
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	function onDragEnd() {
		dragged = null;
		dropAt = null;
	}

	/** Where in the column the pointer is, counting cards other than the one being dragged. */
	function spotAt(column: HTMLElement, layout: Layout, event: DragEvent): DropSpot {
		if (layout === 'folded') return { index: BOTTOM, lineAfter: false };
		const cards = [...column.querySelectorAll<HTMLElement>('ul.cards > .card:not(.dragging)')].map(
			(el) => el.getBoundingClientRect()
		);
		if (layout === 'wrap') return wrapDropAt(cards, event.clientX, event.clientY);
		const after = cards.findIndex((box) => event.clientY < box.top + box.height / 2);
		return { index: after === -1 ? cards.length : after, lineAfter: false };
	}

	function onDragOver(event: DragEvent, columnId: string, layout: Layout) {
		if (!dragged) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		const spot = spotAt(event.currentTarget as HTMLElement, layout, event);
		if (
			dropAt?.columnId !== columnId ||
			dropAt.index !== spot.index ||
			dropAt.lineAfter !== spot.lineAfter
		)
			dropAt = { columnId, ...spot };
	}

	function onDragLeave(event: DragEvent) {
		const column = event.currentTarget as HTMLElement;
		if (!column.contains(event.relatedTarget as Node | null)) dropAt = null;
	}

	/** Whether the drop line goes just above this card (columns that list top to bottom). */
	function lineBefore(cards: { id: string }[], cardId: string): boolean {
		if (cardId === dragged) return false;
		return (
			cards.filter((c) => c.id !== dragged).findIndex((c) => c.id === cardId) === dropAt?.index
		);
	}

	/** Close the column menu a form sits in, once its action is done. */
	const closeMenu: SubmitFunction = ({ formElement }) => {
		return async ({ update }) => {
			await update();
			formElement.closest('details')?.removeAttribute('open');
		};
	};

	async function onDrop(event: DragEvent, columnId: string, layout: Layout) {
		event.preventDefault();
		const cardId = dragged;
		const index = layout === 'folded' ? BOTTOM : dropAt?.columnId === columnId ? dropAt.index : 0;
		onDragEnd();
		if (!cardId) return;

		// Show the move straight away, then save it.
		const order = Object.fromEntries(columns.map((c) => [c.id, c.cards.map((x) => x.id)]));
		const changed = moveId(order, cardId, columnId, index);
		const byId = new Map(columns.flatMap((c) => c.cards).map((x) => [x.id, x]));
		columns = columns.map((c) =>
			changed[c.id] ? { ...c, cards: changed[c.id].map((id) => byId.get(id)!) } : c
		);

		const body = new FormData();
		body.set('cardId', cardId);
		body.set('columnId', columnId);
		body.set('index', String(index));
		// A place among filtered cards needs the label; the bottom of a folded strip is the
		// bottom of the whole column, so it goes without one.
		if (data.label && layout !== 'folded') body.set('label', data.label);
		try {
			const response = await fetch('?/moveCard', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await response.text());
			moveFailed = result.type !== 'success';
		} catch {
			moveFailed = true;
		}
		await invalidateAll();
	}
</script>

<svelte:head>
	<title>Card Table · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<header>
	<h1>Card Table</h1>
	<p class="muted">
		New cards land in Triage. Drag them across as they move along, or park them in Not now.
	</p>
	{#if data.labels.length > 0 || data.label}
		<nav class="labels" aria-label="Show cards with a label">
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a class="label" class:on={!data.label} href={boardHref}>All cards</a>
			{#each data.labels as label (label)}
				<a
					class="label"
					class:on={data.label === label}
					href="{boardHref}?label={encodeURIComponent(label)}"
				>
					{label}
				</a>
			{/each}
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</nav>
	{/if}
	{#if moveFailed}<p class="error" role="alert">
			That move didn't save. The board is back as it was.
		</p>{/if}
</header>

{#snippet top(column: Column)}
	{#if renaming === column.id}
		<form
			class="rename"
			method="POST"
			action="?/renameColumn"
			use:enhance={() =>
				async ({ result, update }) => {
					await update();
					if (result.type === 'success') renaming = null;
				}}
		>
			<input type="hidden" name="columnId" value={column.id} />
			<!-- svelte-ignore a11y_autofocus -->
			<input
				name="name"
				value={column.name}
				aria-label="Column name"
				autofocus
				required
				onkeydown={(e) => e.key === 'Escape' && (renaming = null)}
			/>
			{#if renameErrors?.columnId === column.id}
				<p class="error">{renameErrors.errors.name}</p>
			{/if}
			<div class="actions">
				<button class="btn primary" type="submit">Save</button>
				<button class="btn" type="button" onclick={() => (renaming = null)}>Cancel</button>
			</div>
		</form>
	{:else}
		<div class="head">
			{#if column.kind === 'done' || column.kind === 'not_now'}
				<h2>
					<button
						class="fold"
						aria-expanded="true"
						title="Fold {column.name} away"
						onclick={() => (openStrips[column.id] = false)}
					>
						{column.name}
					</button>
				</h2>
			{:else}
				<h2>{column.name}</h2>
			{/if}
			<span class="count muted">{column.cards.length}</span>
			<details class="menu">
				<summary aria-label="Column options">···</summary>
				<div class="menu-body">
					<button type="button" onclick={() => (renaming = column.id)}>Rename</button>
					{#if column.kind === 'custom'}
						{@const place = custom.indexOf(column)}
						<form method="POST" action="?/shiftColumn" use:enhance={closeMenu}>
							<input type="hidden" name="columnId" value={column.id} />
							{#if place > 0}
								<button name="direction" value="left">Move left</button>
							{/if}
							{#if place < custom.length - 1}
								<button name="direction" value="right">Move right</button>
							{/if}
						</form>
						<form
							method="POST"
							action="?/deleteColumn"
							use:enhance={({ cancel }) => {
								const note = column.cards.length ? ' Its cards will go back to Triage.' : '';
								if (!confirm(`Delete the "${column.name}" column?${note}`)) cancel();
							}}
						>
							<input type="hidden" name="columnId" value={column.id} />
							<button class="danger">Delete column</button>
						</form>
					{/if}
				</div>
			</details>
		</div>
	{/if}
{/snippet}

{#snippet addCard(column: Column)}
	{#if adding === column.id}
		<form class="add" method="POST" action="?/addCard" use:enhance>
			<input type="hidden" name="columnId" value={column.id} />
			<!-- svelte-ignore a11y_autofocus -->
			<textarea
				name="title"
				rows="2"
				placeholder="Card title…"
				aria-label="Card title"
				autofocus
				required
				onkeydown={(e) => {
					if (e.key === 'Enter' && !e.shiftKey) {
						e.preventDefault();
						e.currentTarget.form?.requestSubmit();
					} else if (e.key === 'Escape') adding = null;
				}}></textarea>
			{#if addErrors?.columnId === column.id}
				<p class="error">{addErrors.errors.title ?? addErrors.errors.dueOn}</p>
			{/if}
			<div class="actions">
				<button class="btn primary" type="submit">Add card</button>
				<button class="btn" type="button" onclick={() => (adding = null)}>Done</button>
			</div>
		</form>
	{:else if column.kind !== 'done'}
		<button class="add-button" onclick={() => (adding = column.id)}>+ Add a card</button>
	{/if}
{/snippet}

{#snippet tile(column: Column, item: Column['cards'][number], drop?: 'before' | 'after')}
	<CardTile
		{item}
		projectId={data.project.id}
		today={data.today}
		done={column.kind === 'done'}
		dragging={dragged === item.id}
		{drop}
		ondragstart={(e: DragEvent) => onDragStart(e, item.id)}
		ondragend={onDragEnd}
	/>
{/snippet}

<!-- A column that lists its cards top to bottom: a custom column or an open strip. -->
{#snippet listColumn(column: Column)}
	{@const isDropTarget = dropAt?.columnId === column.id}
	<section
		class="column {column.kind}"
		class:over={isDropTarget}
		aria-label={column.name}
		ondragover={(e) => onDragOver(e, column.id, 'list')}
		ondragleave={onDragLeave}
		ondrop={(e) => onDrop(e, column.id, 'list')}
	>
		{@render top(column)}
		<ul class="cards">
			{#each column.cards as item (item.id)}
				{#if isDropTarget && lineBefore(column.cards, item.id)}
					<li class="drop-line" aria-hidden="true"></li>
				{/if}
				{@render tile(column, item)}
			{/each}
			{#if isDropTarget && dropAt?.index === column.cards.filter((c) => c.id !== dragged).length}
				<li class="drop-line" aria-hidden="true"></li>
			{/if}
		</ul>
		{@render addCard(column)}
	</section>
{/snippet}

<div class="board">
	{#if triage}
		{@const empty = triage.cards.length === 0 && adding !== triage.id && renaming !== triage.id}
		<section
			class="column triage"
			class:over={dropAt?.columnId === triage.id}
			class:empty
			aria-label={triage.name}
			ondragover={(e) => onDragOver(e, triage.id, 'wrap')}
			ondragleave={onDragLeave}
			ondrop={(e) => onDrop(e, triage.id, 'wrap')}
		>
			{@render top(triage)}
			{#if triage.cards.length > 0}
				<ul class="cards">
					{#each triage.cards as item (item.id)}
						{@render tile(triage, item, triageMark?.id === item.id ? triageMark.side : undefined)}
					{/each}
				</ul>
			{/if}
			{@render addCard(triage)}
		</section>
	{/if}

	<div class="custom-row">
		{#each custom as column (column.id)}
			{@render listColumn(column)}
		{/each}
		<section class="column new-column">
			{#if creatingColumn}
				<form
					method="POST"
					action="?/createColumn"
					use:enhance={() =>
						async ({ result, update }) => {
							await update();
							if (result.type === 'success') creatingColumn = false;
						}}
				>
					<!-- svelte-ignore a11y_autofocus -->
					<input
						name="name"
						placeholder="e.g. In progress"
						aria-label="Column name"
						autofocus
						required
						onkeydown={(e) => e.key === 'Escape' && (creatingColumn = false)}
					/>
					{#if columnErrors?.name}<p class="error">{columnErrors.name}</p>{/if}
					<div class="actions">
						<button class="btn primary" type="submit">Add column</button>
						<button class="btn" type="button" onclick={() => (creatingColumn = false)}>
							Cancel
						</button>
					</div>
				</form>
			{:else}
				<button class="btn" onclick={() => (creatingColumn = true)}>+ New column</button>
			{/if}
		</section>
	</div>

	<div class="strips">
		{#each strips as column (column.id)}
			{#if openStrips[column.id]}
				{@render listColumn(column)}
			{:else}
				<section
					class="column {column.kind} folded"
					class:over={dropAt?.columnId === column.id}
					aria-label={column.name}
					ondragover={(e) => onDragOver(e, column.id, 'folded')}
					ondragleave={onDragLeave}
					ondrop={(e) => onDrop(e, column.id, 'folded')}
				>
					<button
						class="unfold"
						aria-expanded="false"
						title="Show the cards in {column.name}"
						onclick={() => (openStrips[column.id] = true)}
					>
						<span class="count muted">{column.cards.length}</span>
						<span class="vertical">{column.name}</span>
					</button>
				</section>
			{/if}
		{/each}
	</div>
</div>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		margin-bottom: calc(var(--space) * 3);
	}
	h1 {
		color: var(--tool);
	}
	header p {
		margin: var(--space) 0 0;
	}
	.labels {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: calc(var(--space) * 2);
	}
	.label {
		padding: 1px 10px;
		border: 1px solid var(--border-soft);
		border-radius: 999px;
		color: var(--muted);
		font-size: var(--step--1);
		font-weight: 600;
		text-decoration: none;
	}
	.label:hover {
		border-color: var(--muted);
		color: var(--text);
	}
	.label.on {
		border-color: var(--accent);
		color: var(--accent);
	}

	/*
	 * The board breaks out of the page width, starting in line with the page. Triage runs across
	 * the top; below it the custom columns scroll sideways on their own, with the Done and Not now
	 * strips always in view on the right.
	 */
	.board {
		--column: 264px;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'triage triage'
			'custom strips';
		align-items: start;
		gap: calc(var(--space) * 1.5);
		margin-inline: calc(50% - 50vw);
		padding: 0 max(calc(var(--space) * 3), calc(50vw - 500px + var(--space) * 3))
			calc(var(--space) * 2);
	}
	.custom-row {
		grid-area: custom;
		display: flex;
		align-items: flex-start;
		gap: calc(var(--space) * 1.5);
		overflow-x: auto;
		padding-bottom: var(--space);
	}
	.strips {
		grid-area: strips;
		display: flex;
		align-items: flex-start;
		gap: calc(var(--space) * 1.5);
	}

	.column {
		flex: 0 0 var(--column);
		display: flex;
		flex-direction: column;
		gap: var(--space);
		max-height: calc(100vh - 220px);
		padding: calc(var(--space) * 1.5);
		background: var(--bg);
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
		transition: border-color 120ms;
	}
	.column.triage {
		grid-area: triage;
		max-height: 50vh;
		border-top: 3px solid var(--tool);
	}
	/* Triage's cards sit side by side and wrap onto more rows. */
	.triage ul {
		--line-room: calc(var(--space) * 0.5 + 3px);
		flex-flow: row wrap;
		/* Room at the sides so the drop line beside a card at a row's edge isn't clipped. */
		padding-inline: var(--line-room);
		margin-inline: calc(var(--line-room) * -1);
	}
	.triage ul > :global(.card) {
		width: calc(var(--column) - var(--space) * 3);
		max-width: 100%;
	}
	/* An empty Triage shrinks to one line: its head and the add button side by side. */
	.column.triage.empty {
		flex-flow: row wrap;
		align-items: center;
		column-gap: calc(var(--space) * 2);
	}
	.column.not_now {
		border-style: dashed;
	}
	.column.not_now h2,
	.column.done h2 {
		color: var(--muted);
	}
	.column.over {
		border-color: var(--accent);
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--space);
	}
	h2 {
		font-size: var(--step-1);
		overflow-wrap: anywhere;
	}
	.fold {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.fold:hover {
		color: var(--text);
	}
	.count {
		font-size: var(--step--1);
		font-weight: 600;
	}

	.menu {
		position: relative;
		margin-left: auto;
	}
	.menu summary {
		list-style: none;
		cursor: pointer;
		padding: 0 6px;
		border-radius: var(--radius-sm);
		color: var(--muted);
		font-weight: 800;
		letter-spacing: 1px;
	}
	.menu summary::-webkit-details-marker {
		display: none;
	}
	.menu summary:hover {
		color: var(--text);
		background: var(--surface-raised);
	}
	.menu-body {
		position: absolute;
		right: 0;
		top: calc(100% + 4px);
		z-index: 2;
		min-width: 160px;
		display: grid;
		padding: 4px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}
	.menu-body form {
		display: contents;
	}
	.menu-body button {
		text-align: left;
		padding: 6px 10px;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.menu-body button:hover {
		background: var(--surface-raised);
	}
	.menu-body .danger {
		color: var(--danger);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--space);
		min-height: calc(var(--space) * 2);
		margin: 0;
		padding: 0;
		overflow-y: auto;
	}
	.drop-line {
		list-style: none;
		height: 3px;
		margin: -2px 0;
		border-radius: 2px;
		background: var(--accent);
	}

	.add,
	.rename,
	.new-column form {
		display: grid;
		gap: var(--space);
	}
	.add textarea,
	.rename input,
	.new-column input {
		font: inherit;
		color: var(--text);
		padding: 8px 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		resize: vertical;
	}
	.actions {
		display: flex;
		gap: var(--space);
	}
	.add-button {
		align-self: flex-start;
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.add-button:hover {
		text-decoration: underline;
	}

	.new-column {
		flex-basis: auto;
		background: none;
		border: 0;
		padding-inline: 0;
	}
	.new-column:has(form) {
		flex-basis: var(--column);
		border: 1px dashed var(--border-soft);
		padding-inline: calc(var(--space) * 1.5);
	}

	.column.folded {
		flex-basis: auto;
		padding: 0;
	}
	.unfold {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space);
		padding: calc(var(--space) * 1.5) var(--space);
		border: 0;
		background: none;
		color: var(--muted);
		font: 700 var(--step-0) / 1.2 var(--font);
		cursor: pointer;
	}
	.unfold:hover {
		color: var(--text);
	}
	.vertical {
		writing-mode: vertical-rl;
	}

	/* On a narrow window the sections stack: Triage, the custom columns, then the strips. */
	@media (max-width: 720px) {
		.board {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas:
				'triage'
				'custom'
				'strips';
		}
		.strips {
			flex-direction: column;
			align-items: stretch;
		}
		.strips .column {
			flex-basis: auto;
		}
		.unfold {
			flex-direction: row;
			justify-content: flex-start;
			width: 100%;
		}
		.vertical {
			writing-mode: horizontal-tb;
		}
	}
</style>
