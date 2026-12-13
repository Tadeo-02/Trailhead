<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		barFor,
		dayCenter,
		defaultFrom,
		overlaps,
		shortDate,
		spanLabel,
		stretches,
		weekLabels,
		type Span
	} from '#lib/lineup.ts';
	import type { LineupRow } from '#lib/server/lineup.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const win = $derived(data.win);
	const today = $derived(data.today);
	const rows = $derived(data.lineup.rows);
	const weeks = $derived(weekLabels(win));
	const todayAt = $derived(dayCenter(today, win));
	const atToday = $derived(win.from === defaultFrom(today));

	type Dated = LineupRow & Span;
	const dated = $derived(rows.filter((r): r is Dated => r.startsOn !== null));
	const busy = $derived(stretches(dated, win));
	const clashes = $derived(overlaps(dated, win));
	const nothingYet = $derived(
		rows.length === 0 && data.lineup.outside.length === 0 && data.lineup.undated.length === 0
	);

	const lineupAt = (from: string) => resolve(`/lineup?from=${from}`);
	const names = (items: { name: string }[]) =>
		items.length > 2
			? `${items
					.slice(0, -1)
					.map((i) => i.name)
					.join(', ')} and ${items.at(-1)!.name}`
			: items.map((i) => i.name).join(' and ');
	/** Milestones in view with their position and the room up to the next one, both in %. */
	const placeMilestones = (list: LineupRow['milestones']) => {
		const placed = list.flatMap((m) => {
			const at = dayCenter(m.on, win);
			return at === null ? [] : [{ ...m, at, room: 0 }];
		});
		placed.forEach((m, i) => (m.room = (placed[i + 1]?.at ?? 100) - m.at));
		return placed;
	};
	const pos = (b: { left: number; width: number }) => `left: ${b.left}%; width: ${b.width}%;`;
</script>

<svelte:head>
	<title>Lineup · Trailhead</title>
</svelte:head>

<header class="head">
	<div>
		<h1>Lineup</h1>
		<p class="muted">
			{spanLabel({ startsOn: win.from, endsOn: win.to }, today)} · every project side by side
		</p>
	</div>
	<nav class="pager" aria-label="Move the timeline">
		<a class="btn" href={lineupAt(data.earlier)}>
			<span aria-hidden="true">‹</span> Earlier
		</a>
		<a class="btn" href={resolve('/lineup')} aria-current={atToday ? 'true' : undefined}>Today</a>
		<a class="btn" href={lineupAt(data.later)}>
			Later <span aria-hidden="true">›</span>
		</a>
	</nav>
</header>

{#if nothingYet}
	<div class="panel empty">
		<h2>No projects yet</h2>
		<p class="muted">Give a project start and end dates and it shows up here as a bar.</p>
		<a class="btn primary" href={resolve('/projects/new')}>New project</a>
	</div>
{:else}
	<div class="scroller">
		<div class="chart" style:--weeks={win.weeks.length}>
			<div class="row scale" aria-hidden="true">
				<div class="name"></div>
				<div class="track">
					{#each weeks as w, i (w.date)}
						<span class="week" style:left="{(i / weeks.length) * 100}%">
							{#if w.month}<b>{w.month}</b>{/if}
							{w.day}
						</span>
					{/each}
					{#if todayAt !== null}
						<span class="today-tag" style:left="{todayAt}%">Today</span>
					{/if}
				</div>
			</div>

			{#if dated.length}
				<div class="row load">
					<div class="name muted">At once</div>
					<div class="track">
						{#each busy as s (s.from)}
							{@const bar = barFor({ startsOn: s.from, endsOn: s.to }, win)}
							{#if bar}
								<span
									class="load-seg"
									class:clash={s.items.length > 1}
									style={pos(bar)}
									title="{spanLabel({ startsOn: s.from, endsOn: s.to }, today)}: {names(s.items)}"
								>
									{#if s.items.length > 1}{s.items.length}{/if}
								</span>
							{/if}
						{/each}
						{#if todayAt !== null}<span class="today" style:left="{todayAt}%"></span>{/if}
					</div>
				</div>
			{/if}

			{#each rows as row (row.id)}
				{@const bar = row.startsOn
					? barFor({ startsOn: row.startsOn, endsOn: row.endsOn }, win)
					: null}
				<div class="row project">
					<div class="name">
						<a href={resolve('/projects/[id]', { id: row.id })}>{row.name}</a>
						<span class="muted">
							{row.startsOn
								? spanLabel({ startsOn: row.startsOn, endsOn: row.endsOn }, today)
								: 'No dates'}
						</span>
					</div>
					<div class="track">
						{#if todayAt !== null}<span class="today" style:left="{todayAt}%"></span>{/if}
						{#if bar}
							<a
								class="bar"
								class:open-start={bar.openStart}
								class:open-end={bar.openEnd}
								style={pos(bar)}
								href={resolve('/projects/[id]', { id: row.id })}
								tabindex="-1"
								aria-hidden="true"
							></a>
						{/if}
						{#each placeMilestones(row.milestones) as m (m.id)}
							<a
								class="milestone"
								style:left="{m.at}%"
								style:max-width="calc({m.room}% - 4px)"
								title="{m.title} · {shortDate(m.on, today)}"
								href={resolve('/projects/[id]/schedule/[entryId]', {
									id: row.id,
									entryId: m.id
								})}
							>
								<span class="diamond" aria-hidden="true"></span>
								<span class="label">{m.title}</span>
								<span class="sr">, {shortDate(m.on, today)}</span>
							</a>
						{/each}
					</div>
				</div>
			{:else}
				<div class="row">
					<div class="name"></div>
					<p class="track none muted">Nothing is running in these weeks.</p>
				</div>
			{/each}
		</div>
	</div>

	<div class="notes">
		<section aria-labelledby="clash-title">
			<h2 id="clash-title">Running at the same time</h2>
			{#if clashes.length}
				<ul class="clashes">
					{#each clashes as c (c.from)}
						<li>
							<span class="when">{spanLabel({ startsOn: c.from, endsOn: c.to }, today)}</span>
							{names(c.items)}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="muted">No overlaps in these weeks.</p>
			{/if}
		</section>

		{#if data.lineup.outside.length}
			<section aria-labelledby="outside-title">
				<h2 id="outside-title">Outside these weeks</h2>
				<ul>
					{#each data.lineup.outside as p (p.id)}
						<li>
							<a href={lineupAt(p.startsOn!)}>{p.name}</a>
							<span class="muted">
								{spanLabel({ startsOn: p.startsOn!, endsOn: p.endsOn }, today)}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if data.lineup.undated.length}
			<section aria-labelledby="undated-title">
				<h2 id="undated-title">No dates yet</h2>
				<ul>
					{#each data.lineup.undated as p (p.id)}
						<li>
							<span>{p.name}</span>
							<a href={resolve('/projects/[id]/settings', { id: p.id })}>Add dates</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}

<style>
	.head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: calc(var(--space) * 3);
		margin-bottom: calc(var(--space) * 4);
		flex-wrap: wrap;
	}
	.head p {
		margin: 6px 0 0;
		font-size: var(--step--1);
	}
	.pager {
		display: flex;
		gap: var(--space);
	}
	.pager [aria-current] {
		border-color: var(--muted);
	}

	.empty {
		max-width: 520px;
		margin: 0 auto;
		text-align: center;
	}
	.empty p {
		margin: 10px 0 20px;
	}

	/* The chart scrolls sideways on narrow screens; project names stay put. */
	.scroller {
		overflow-x: auto;
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.chart {
		--names: 200px;
		min-width: 760px;
	}
	@media (max-width: 600px) {
		.chart {
			--names: 132px;
		}
		.name {
			padding-inline: calc(var(--space) * 1.5);
		}
	}
	.row {
		display: grid;
		grid-template-columns: var(--names) 1fr;
		border-top: 1px solid var(--border-soft);
	}
	.row:first-child {
		border-top: 0;
	}
	.name {
		position: sticky;
		left: 0;
		z-index: 2;
		display: grid;
		align-content: center;
		gap: 2px;
		padding: calc(var(--space) * 1.25) calc(var(--space) * 2);
		background: var(--surface);
		border-right: 1px solid var(--border-soft);
		min-width: 0;
	}
	.name a {
		color: var(--text);
		font-weight: 650;
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name a:hover {
		text-decoration: underline;
	}
	.name span {
		font-size: var(--step--1);
	}

	/* Week lines run behind every row. */
	.track {
		position: relative;
		margin: 0;
		background-image: linear-gradient(to right, var(--border-soft) 1px, transparent 1px);
		background-size: calc(100% / var(--weeks)) 100%;
	}

	.scale .track {
		height: 48px;
	}
	.week {
		position: absolute;
		bottom: 8px;
		padding-left: 6px;
		font-size: var(--step--1);
		color: var(--muted);
		white-space: nowrap;
	}
	.week b {
		display: block;
		color: var(--tool);
		font-weight: 700;
	}
	.today-tag {
		position: absolute;
		bottom: 6px;
		z-index: 1;
		transform: translateX(-50%);
		padding: 0 8px;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-ink);
		font-size: var(--step--1);
		font-weight: 700;
	}
	.today {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		margin-left: -1px;
		background: var(--accent);
		pointer-events: none;
	}

	/* "At once": how many projects run each day; two or more turn coral. */
	.load .name {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.load .track {
		height: 36px;
	}
	.load-seg {
		position: absolute;
		top: 12px;
		height: 12px;
		background: var(--border-soft);
		border-left: 1px solid var(--surface);
		font-size: 0;
	}
	.load-seg.clash {
		top: 6px;
		height: 24px;
		display: grid;
		place-items: center;
		background: var(--tool);
		color: var(--accent-ink);
		font-size: var(--step--1);
		font-weight: 800;
		line-height: 1;
		overflow: hidden;
	}

	.project .track {
		min-height: 60px;
	}
	.bar {
		position: absolute;
		top: 50%;
		height: 24px;
		transform: translateY(-50%);
		border: 1px solid var(--accent);
		border-radius: 999px;
		/* See-through, so the today line shows behind it. */
		background: color-mix(in srgb, var(--accent) 18%, transparent);
	}
	.bar:hover {
		background: color-mix(in srgb, var(--accent) 30%, transparent);
	}
	/* Bars that run past the window edge lose their rounded end and fade out. */
	.bar.open-start {
		border-left: 0;
		border-top-left-radius: 0;
		border-bottom-left-radius: 0;
		mask-image: linear-gradient(to right, transparent, #000 24px);
	}
	.bar.open-end {
		border-right: 0;
		border-top-right-radius: 0;
		border-bottom-right-radius: 0;
		mask-image: linear-gradient(to left, transparent, #000 24px);
	}
	.bar.open-start.open-end {
		mask-image: linear-gradient(to right, transparent, #000 24px calc(100% - 24px), transparent);
	}

	/* A milestone is a coral diamond on the bar's line, labelled to its right
	   up to the next milestone. Its left edge sits on the day's center. */
	.milestone {
		position: absolute;
		top: 50%;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 6px;
		height: 22px;
		margin: -11px 0 0 -7px;
		padding-right: 6px;
		border-radius: var(--radius-sm);
		color: var(--text);
		font-size: var(--step--1);
		font-weight: 600;
		text-decoration: none;
		min-width: 14px;
	}
	.milestone:hover .label {
		text-decoration: underline;
	}
	.diamond {
		flex: none;
		width: 10px;
		height: 10px;
		margin-left: 2px;
		transform: rotate(45deg);
		background: var(--tool);
		outline: 2px solid var(--surface);
	}
	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-shadow: 0 0 3px var(--surface);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.none {
		display: flex;
		align-items: center;
		padding: calc(var(--space) * 2);
		min-height: 60px;
	}

	.notes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: calc(var(--space) * 4);
		margin-top: calc(var(--space) * 4);
	}
	.notes h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 1.5);
	}
	.notes p {
		margin: 0;
	}
	.notes ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space);
	}
	.notes li {
		display: flex;
		flex-wrap: wrap;
		gap: 2px calc(var(--space) * 1.5);
		align-items: baseline;
	}
	.clashes li {
		display: grid;
	}
	.when {
		font-size: var(--step--1);
		font-weight: 700;
		color: var(--tool);
	}
	.notes .muted {
		font-size: var(--step--1);
	}
</style>
