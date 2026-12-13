<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import EntryForm from '#lib/components/EntryForm.svelte';
	import {
		addMonths,
		coversDay,
		formatDay,
		formatMonth,
		formatTime,
		projectMarks,
		weekdayNames,
		type ProjectMark
	} from '#lib/schedule.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const project = $derived(data.project);
	const monthHref = (month: string) =>
		resolve(`/projects/[id]/schedule?month=${month}`, { id: project.id });
	const newHref = (day: string) =>
		resolve(`/projects/[id]/schedule?month=${data.month}&new=${day}`, { id: project.id });
	const entryHref = (entryId: string) =>
		resolve('/projects/[id]/schedule/[entryId]', { id: project.id, entryId });
	const settingsHref = $derived(resolve('/projects/[id]/settings', { id: project.id }));
	const todoHref = (todoId: string) =>
		resolve('/projects/[id]/todos/items/[todoId]', { id: project.id, todoId });

	const createErrors = $derived(form?.create?.errors);
	const createValues = $derived(form?.create?.values as Record<string, string> | undefined);
	const showForm = $derived(data.newOn !== null || !!createErrors);

	const names = weekdayNames();

	// The project's own start and end dates, set in its settings.
	const marks = $derived(projectMarks(project));
	const inProject = (day: string) =>
		!!project.startsOn && !!project.endsOn && project.startsOn <= day && day <= project.endsOn;
	const projectRange = $derived(
		project.startsOn
			? project.endsOn && project.endsOn !== project.startsOn
				? `${formatDay(project.startsOn, data.today)} – ${formatDay(project.endsOn, data.today)}`
				: project.endsOn
					? formatDay(project.startsOn, data.today)
					: `From ${formatDay(project.startsOn, data.today)}, ongoing`
			: null
	);

	interface DayItems {
		marks: ProjectMark[];
		entries: typeof data.entries;
		todos: typeof data.todos;
	}
	const days = $derived(
		new Map<string, DayItems>(
			data.weeks.flat().map((day) => [
				day,
				{
					marks: marks.filter((m) => m.on === day),
					entries: data.entries.filter((e) => coversDay(e, day)),
					todos: data.todos.filter((t) => t.dueOn === day)
				}
			])
		)
	);
	const busyDays = $derived(
		data.weeks
			.flat()
			.filter((day) => day.startsWith(data.month))
			.filter((day) => {
				const items = days.get(day)!;
				return items.marks.length + items.entries.length + items.todos.length > 0;
			})
	);

	const feedUrl = $derived(new URL(data.feedPath, page.url.origin).href);
	const webcalUrl = $derived(feedUrl.replace(/^https?:/, 'webcal:'));
	let copied = $state(false);
	async function copyFeed() {
		await navigator.clipboard.writeText(feedUrl);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	// Coming up: events and milestones, with the project's own dates slotted in by day.
	type Upcoming =
		| { type: 'entry'; on: string; entry: (typeof data.entries)[number] }
		| { type: 'mark'; on: string; mark: ProjectMark };
	const upcoming = $derived(
		[
			...data.upcoming.map((entry): Upcoming => ({ type: 'entry', on: entry.startsOn, entry })),
			...marks
				.filter((mark) => mark.on >= data.today)
				.map((mark): Upcoming => ({ type: 'mark', on: mark.on, mark }))
		]
			.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))
			.slice(0, 5)
	);

	function whenLabel(entry: (typeof data.entries)[number]): string {
		let label = formatDay(entry.startsOn, data.today);
		if (entry.endsOn) label += ` – ${formatDay(entry.endsOn, data.today)}`;
		if (entry.startTime) {
			label += ` · ${formatTime(entry.startTime)}`;
			if (entry.endTime) label += `–${formatTime(entry.endTime)}`;
		}
		return label;
	}

	function timeLabel(entry: (typeof data.entries)[number], day: string): string {
		if (!entry.startTime || day !== entry.startsOn) return '';
		return formatTime(entry.startTime);
	}
</script>

<svelte:head>
	<title>Schedule · {project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: project.id })}>{project.name}</a>
</p>

<header>
	<h1>Schedule</h1>
	<div class="header-actions">
		<details class="subscribe">
			<summary class="btn">Subscribe</summary>
			<div class="panel popover">
				<h3>Add this schedule to your calendar</h3>
				<p class="muted">
					Subscribe from Google Calendar, Apple Calendar or Outlook with this address. Events,
					milestones and to-do due dates all show up, and your calendar app keeps them in sync.
				</p>
				<div class="feed">
					<input readonly value={feedUrl} aria-label="Calendar feed address" />
					<button class="btn" type="button" onclick={copyFeed}>{copied ? 'Copied' : 'Copy'}</button>
				</div>
				<p class="links">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- external webcal: link and file download -->
					<a href={webcalUrl}>Open in calendar app</a>
					<span class="muted">·</span>
					<a href="{data.feedPath}?download" download="schedule.ics">Download .ics</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</p>
			</div>
		</details>
		{#if !showForm}
			<a class="btn primary" href={newHref(data.today)} data-sveltekit-noscroll>New event</a>
		{/if}
	</div>
</header>

{#if showForm}
	<div class="panel new-entry">
		<h2>Add to the schedule</h2>
		<EntryForm
			action="?/create"
			values={createValues ?? { startsOn: data.newOn ?? data.today }}
			errors={createErrors}
			submitLabel="Add it"
		>
			{#snippet actions()}
				<a class="btn" href={monthHref(data.month)} data-sveltekit-noscroll>Cancel</a>
			{/snippet}
		</EntryForm>
	</div>
{/if}

<nav class="month-nav" aria-label="Month">
	<div class="month-title">
		<h2>{formatMonth(data.month)}</h2>
		{#if projectRange}
			<p class="project-range muted">
				<span class="flag" aria-hidden="true"></span>
				<span>Project: {projectRange}</span>
				<a href={settingsHref}>Edit dates</a>
			</p>
		{/if}
	</div>
	<div>
		<a class="btn" href={monthHref(addMonths(data.month, -1))} aria-label="Previous month">‹</a>
		{#if data.month !== data.today.slice(0, 7)}
			<a class="btn" href={monthHref(data.today.slice(0, 7))}>Today</a>
		{/if}
		<a class="btn" href={monthHref(addMonths(data.month, 1))} aria-label="Next month">›</a>
	</div>
</nav>

{#snippet dayItems(day: string)}
	{@const items = days.get(day)!}
	<ul class="items">
		{#each items.marks as mark (mark.kind)}
			<li>
				<a class="item project-mark" href={settingsHref} title="{mark.label}: {project.name}">
					<span class="flag" aria-hidden="true"></span>
					<span class="title">{mark.label}</span>
				</a>
			</li>
		{/each}
		{#each items.entries as entry (entry.id)}
			<li>
				<a
					class="item {entry.kind}"
					class:continues={day !== entry.startsOn}
					href={entryHref(entry.id)}
					title={entry.title}
				>
					{#if entry.kind === 'milestone'}<span class="diamond" aria-hidden="true"></span>{/if}
					{#if timeLabel(entry, day)}<span class="time">{timeLabel(entry, day)}</span>{/if}
					<span class="title">{entry.title}</span>
				</a>
			</li>
		{/each}
		{#each items.todos as item (item.id)}
			<li>
				<a class="item todo" class:done={item.done} href={todoHref(item.id)} title={item.title}>
					<span class="box" aria-hidden="true"></span>
					<span class="sr-only">{item.done ? 'Done:' : 'Due:'}</span>
					<span class="title">{item.title}</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<div class="calendar" role="grid" aria-label={formatMonth(data.month)}>
	<div class="weekdays" role="row">
		{#each names as name (name)}<div role="columnheader">{name}</div>{/each}
	</div>
	{#each data.weeks as week (week[0])}
		<div class="week" role="row">
			{#each week as day (day)}
				<div
					class="day"
					class:outside={!day.startsWith(data.month)}
					class:today={day === data.today}
					class:in-project={inProject(day)}
					role="gridcell"
				>
					<a
						class="date"
						href={newHref(day)}
						data-sveltekit-noscroll
						aria-label="Add on {formatDay(day, data.today)}"
					>
						{Number(day.slice(8))}
					</a>
					{@render dayItems(day)}
				</div>
			{/each}
		</div>
	{/each}
</div>

<div class="agenda">
	{#if busyDays.length === 0}
		<p class="muted">Nothing on the schedule this month.</p>
	{/if}
	{#each busyDays as day (day)}
		<section class:today={day === data.today}>
			<h3>{formatDay(day, data.today)}</h3>
			{@render dayItems(day)}
		</section>
	{/each}
</div>

<p class="legend muted">
	{#if marks.length > 0}
		<span><span class="flag" aria-hidden="true"></span> Project start / end</span>
	{/if}
	<span><span class="diamond" aria-hidden="true"></span> Milestone</span>
	<span><span class="box" aria-hidden="true"></span> To-do due</span>
	<span class="hint">Click a date to add something on it.</span>
</p>

<section class="upcoming">
	<h2>Coming up</h2>
	{#if upcoming.length === 0}
		<p class="muted">No events or milestones ahead.</p>
	{:else}
		<ul>
			{#each upcoming as item (item.type === 'entry' ? item.entry.id : `mark-${item.mark.kind}`)}
				<li>
					{#if item.type === 'entry'}
						{@const entry = item.entry}
						<span class="when muted">{whenLabel(entry)}</span>
						<a class:milestone={entry.kind === 'milestone'} href={entryHref(entry.id)}>
							{#if entry.kind === 'milestone'}<span class="diamond" aria-hidden="true"></span>{/if}
							{entry.title}
						</a>
					{:else}
						<span class="when muted">{formatDay(item.on, data.today)}</span>
						<a class="project-mark" href={settingsHref}>
							<span class="flag" aria-hidden="true"></span>
							{item.mark.label}
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 4);
	}
	h1 {
		color: var(--tool);
	}
	.header-actions {
		display: flex;
		flex-shrink: 0;
		white-space: nowrap;
		gap: var(--space);
		align-items: center;
	}

	/* Subscribe popover */
	.subscribe {
		position: relative;
	}
	.subscribe summary {
		list-style: none;
	}
	.subscribe summary::-webkit-details-marker {
		display: none;
	}
	.popover {
		position: absolute;
		right: 0;
		top: calc(100% + var(--space));
		width: min(420px, 90vw);
		z-index: 2;
		padding: calc(var(--space) * 2.5);
	}
	.popover p {
		margin: var(--space) 0;
		font-size: var(--step--1);
	}
	.feed {
		display: flex;
		gap: var(--space);
	}
	.feed input {
		flex: 1;
		min-width: 0;
		font: inherit;
		font-size: var(--step--1);
		color: var(--text);
		padding: 6px 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.links {
		display: flex;
		gap: var(--space);
		margin-bottom: 0;
	}

	.new-entry {
		margin-bottom: calc(var(--space) * 4);
	}
	.new-entry h2 {
		font-size: var(--step-1);
		margin-bottom: calc(var(--space) * 2);
	}

	.month-nav {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: calc(var(--space) * 2);
	}
	.month-nav h2 {
		font-size: var(--step-2);
	}
	.project-range {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px 6px;
		margin: 4px 0 0;
		font-size: var(--step--1);
	}
	.month-nav > div:last-child {
		display: flex;
		gap: var(--space);
	}

	/* Month grid */
	.calendar {
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--surface);
	}
	.weekdays,
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}
	.weekdays div {
		padding: 6px var(--space);
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--muted);
		border-bottom: 1px solid var(--border-soft);
	}
	.day {
		min-height: 112px;
		padding: 4px 4px var(--space);
		border-right: 1px solid var(--border-soft);
		border-bottom: 1px solid var(--border-soft);
		min-width: 0;
	}
	.day:nth-child(7n) {
		border-right: 0;
	}
	.week:last-child .day {
		border-bottom: 0;
	}
	.day.outside {
		background: var(--bg);
	}
	/* Days between the project's start and end get a thin accent rule along the top. */
	.day.in-project {
		box-shadow: inset 0 2px 0 var(--accent);
	}
	.day.outside .date {
		color: var(--muted);
		opacity: 0.6;
	}
	.date {
		display: inline-grid;
		place-items: center;
		min-width: 26px;
		height: 26px;
		padding: 0 4px;
		margin-bottom: 2px;
		border-radius: 999px;
		border: 1px solid transparent;
		font-size: var(--step--1);
		font-weight: 650;
		color: var(--text);
		text-decoration: none;
	}
	.date:hover {
		border-color: var(--muted);
	}
	.day.today .date {
		background: var(--accent);
		color: var(--accent-ink);
	}

	.items {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 1px 6px;
		border-radius: var(--radius-sm);
		border: 1px solid transparent;
		font-size: var(--step--1);
		line-height: 1.45;
		color: var(--text);
		text-decoration: none;
		min-width: 0;
	}
	.item:hover {
		border-color: var(--muted);
	}
	.item .title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.item.event {
		background: var(--surface-raised);
	}
	.item.event.continues {
		color: var(--muted);
	}
	.item.milestone {
		color: var(--tool);
		font-weight: 650;
	}
	.item.todo {
		color: var(--muted);
	}
	.item.project-mark {
		color: var(--accent);
		font-weight: 650;
	}
	.item.todo.done .title {
		text-decoration: line-through;
	}
	.time {
		color: var(--accent);
		font-weight: 600;
		flex-shrink: 0;
	}

	.diamond {
		display: inline-block;
		flex-shrink: 0;
		width: 8px;
		height: 8px;
		background: var(--tool);
		transform: rotate(45deg);
	}
	/* A small pennant: the project's own start or end. */
	.flag {
		display: inline-block;
		flex-shrink: 0;
		width: 9px;
		height: 10px;
		background: var(--accent);
		/* Pole down the left, pennant off the top. */
		clip-path: polygon(0 0, 100% 30%, 18% 60%, 18% 100%, 0 100%);
	}
	.box {
		display: inline-block;
		flex-shrink: 0;
		width: 10px;
		height: 10px;
		border: 1.5px solid var(--muted);
		border-radius: 3px;
	}
	.done .box {
		background: var(--accent);
		border-color: var(--accent);
	}

	/* Narrow screens: a list of busy days instead of the grid */
	.agenda {
		display: none;
	}
	.agenda section {
		padding: var(--space) 0;
		border-bottom: 1px solid var(--border-soft);
	}
	.agenda h3 {
		font-size: var(--step--1);
		margin-bottom: 4px;
	}
	.agenda section.today h3 {
		color: var(--accent);
	}
	@media (max-width: 720px) {
		.calendar {
			display: none;
		}
		.agenda {
			display: block;
		}
		.legend .hint {
			display: none;
		}
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: calc(var(--space) * 2);
		font-size: var(--step--1);
		margin: calc(var(--space) * 1.5) 0 0;
	}
	.legend > span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.upcoming {
		margin-top: calc(var(--space) * 5);
	}
	.upcoming h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: var(--space);
	}
	.upcoming ul {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.upcoming li {
		display: flex;
		gap: calc(var(--space) * 2);
		align-items: baseline;
		padding: var(--space) 0;
		border-bottom: 1px solid var(--border-soft);
	}
	.upcoming .when {
		font-size: var(--step--1);
		font-weight: 600;
		min-width: 190px;
	}
	.upcoming a {
		color: var(--text);
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.upcoming a:hover {
		text-decoration: underline;
	}
	.upcoming a.project-mark {
		color: var(--accent);
		font-weight: 650;
	}
	.upcoming a.milestone {
		color: var(--tool);
		font-weight: 650;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
