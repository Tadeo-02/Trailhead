<script lang="ts">
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CardTile from '#lib/components/CardTile.svelte';
	import { moveId } from '#lib/cards.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The board as shown. It follows the server, but a drop rearranges it right away.
	let columns = $derived(data.columns);

	let adding = $state<string | null>(null);
	let renaming = $state<string | null>(null);
	let creatingColumn = $state(false);
	// Not now starts folded into a narrow strip; cards can still be dropped on it.
	let notNowOpen = $state(false);

	let dragged = $state<string | null>(null);
	let dropAt = $state<{ columnId: string; index: number } | null>(null);
	let moveFailed = $state(false);

	const boardHref = $derived(resolve('/projects/[id]/cards', { id: data.project.id }));
	const customCount = $derived(columns.filter((c) => c.kind === 'custom').length);
	const columnErrors = $derived(
		form?.createColumn && 'errors' in form.createColumn ? form.createColumn.errors : undefined
	);
	const addErrors = $derived(form?.addCard && 'errors' in form.addCard ? form.addCard : undefined);
	const renameErrors = $derived(
		form?.renameColumn && 'errors' in form.renameColumn ? form.renameColumn : undefined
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
	function indexAt(list: HTMLElement, y: number): number {
		const cards = [...list.querySelectorAll<HTMLElement>(':scope > .card:not(.dragging)')];
		const after = cards.findIndex((el) => {
			const box = el.getBoundingClientRect();
			return y < box.top + box.height / 2;
		});
		return after === -1 ? cards.length : after;
	}

	function onDragOver(event: DragEvent, columnId: string) {
		if (!dragged) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		const list = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('ul');
		const index = list ? indexAt(list, event.clientY) : 0;
		if (dropAt?.columnId !== columnId || dropAt.index !== index) dropAt = { columnId, index };
	}

	function onDragLeave(event: DragEvent) {
		const column = event.currentTarget as HTMLElement;
		if (!column.contains(event.relatedTarget as Node | null)) dropAt = null;
	}

	/** Whether the drop line goes just above this card. */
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

	async function onDrop(event: DragEvent, columnId: string) {
		event.preventDefault();
		const cardId = dragged;
		const index = dropAt?.columnId === columnId ? dropAt.index : 0;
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
		if (data.label) body.set('label', data.label);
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

<div class="board">
	{#each columns as column, i (column.id)}
		{@const isDropTarget = dropAt?.columnId === column.id}
		<section
			class="column {column.kind}"
			class:over={isDropTarget}
			class:folded={column.kind === 'not_now' && !notNowOpen}
			aria-label={column.name}
			ondragover={(e) => onDragOver(e, column.id)}
			ondragleave={onDragLeave}
			ondrop={(e) => onDrop(e, column.id)}
		>
			{#if column.kind === 'not_now' && !notNowOpen}
				<button
					class="unfold"
					onclick={() => (notNowOpen = true)}
					title="Show the cards parked in {column.name}"
				>
					<span class="count muted">{column.cards.length}</span>
					<span class="vertical">{column.name}</span>
				</button>
			{:else if renaming === column.id}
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
					<h2>{column.name}</h2>
					<span class="count muted">{column.cards.length}</span>
					<details class="menu">
						<summary aria-label="Column options">···</summary>
						<div class="menu-body">
							<button type="button" onclick={() => (renaming = column.id)}>Rename</button>
							{#if column.kind === 'not_now'}
								<button type="button" onclick={() => (notNowOpen = false)}>Fold away</button>
							{/if}
							{#if column.kind === 'custom'}
								{@const place = columns.filter((c) => c.kind === 'custom').indexOf(column)}
								<form method="POST" action="?/shiftColumn" use:enhance={closeMenu}>
									<input type="hidden" name="columnId" value={column.id} />
									{#if place > 0}
										<button name="direction" value="left">Move left</button>
									{/if}
									{#if place < customCount - 1}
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

			{#if column.kind !== 'not_now' || notNowOpen}
				<ul>
					{#each column.cards as item (item.id)}
						{#if isDropTarget && lineBefore(column.cards, item.id)}
							<li class="drop-line" aria-hidden="true"></li>
						{/if}
						<CardTile
							{item}
							projectId={data.project.id}
							today={data.today}
							done={column.kind === 'done'}
							dragging={dragged === item.id}
							ondragstart={(e: DragEvent) => onDragStart(e, item.id)}
							ondragend={onDragEnd}
						/>
					{/each}
					{#if isDropTarget && dropAt?.index === column.cards.filter((c) => c.id !== dragged).length}
						<li class="drop-line" aria-hidden="true"></li>
					{/if}
				</ul>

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
			{/if}
		</section>

		{#if column.kind === 'custom' ? i === columns.findLastIndex((c) => c.kind === 'custom') : column.kind === 'triage' && customCount === 0}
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
		{/if}
	{/each}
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

	/* The board breaks out of the page width and scrolls sideways, starting in line with the page. */
	.board {
		--column: 264px;
		display: flex;
		align-items: flex-start;
		gap: calc(var(--space) * 1.5);
		margin-inline: calc(50% - 50vw);
		padding: 0 max(calc(var(--space) * 3), calc(50vw - 500px + var(--space) * 3))
			calc(var(--space) * 2);
		overflow-x: auto;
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
		border-top: 3px solid var(--tool);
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
</style>
