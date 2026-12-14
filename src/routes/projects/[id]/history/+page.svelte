<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import { timeAgo, type HistoryEntry } from '#lib/history.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let syncing = $state(false);
	const repoUrl = $derived(data.source ? `https://github.com/${data.source.repo}` : '');
	const allHref = $derived(resolve(`/projects/[id]/history?all`, { id: data.project.id }));

	function meta(entry: HistoryEntry): string {
		const parts = [entry.kind === 'pr' ? `#${entry.number}` : entry.sha];
		if (entry.author) parts.push(entry.author);
		if (entry.commits !== null && entry.commits > 1) parts.push(`${entry.commits} commits`);
		return parts.join(' · ');
	}

	function formatDate(date: string): string {
		const [y, m, d] = date.split('-').map(Number);
		return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	const syncEnhance = () => {
		syncing = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			syncing = false;
		};
	};
</script>

<svelte:head>
	<title>Version history · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<header>
	<h1>Version history</h1>
	{#if data.source}
		<form method="POST" action="?/sync" use:enhance={syncEnhance}>
			<button class="btn" disabled={syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
		</form>
	{/if}
</header>

{#if !data.source}
	<div class="panel empty">
		<div class="sketch"><ToolSketch tool="history" /></div>
		<h2>Follow a repository</h2>
		<p class="muted">
			Link the project's GitHub repository and its merged pull requests and commits show up here in
			plain words, grouped by release or by week: what's new, what got fixed, and what changed
			behind the scenes.
		</p>
		<form method="POST" action="?/link" use:enhance={syncEnhance} class="link-form">
			<div class="field">
				<label for="repo">GitHub repository</label>
				<input
					id="repo"
					name="repo"
					placeholder="owner/name or https://github.com/owner/name"
					autocomplete="off"
					required
				/>
				{#if form?.errors?.repo}<p class="error">{form.errors.repo}</p>{/if}
			</div>
			<button class="btn primary" disabled={syncing}>
				{syncing ? 'Reading GitHub…' : 'Link repository'}
			</button>
		</form>
		{#if !data.tokenSet}
			<p class="muted small">
				Public repositories work as they are. For private ones, or to sync more often, add a
				<code>GITHUB_TOKEN</code> to <code>.env</code>.
			</p>
		{/if}
	</div>
{:else}
	<p class="source muted">
		<a href={repoUrl} rel="external noopener" target="_blank">{data.source.repo}</a>
		{#if data.source.defaultBranch}· {data.source.defaultBranch}{/if}
		· {data.source.syncedAt
			? `synced ${timeAgo(data.source.syncedAt, data.now)}`
			: 'not synced yet'}
	</p>

	{#if data.source.error}
		<p class="panel problem" role="alert">{data.source.error}</p>
	{/if}

	{#if data.periods.length === 0}
		{#if data.source.syncedAt}
			<p class="muted">Nothing merged into {data.source.defaultBranch} yet.</p>
		{/if}
	{:else}
		<ol class="timeline">
			{#each data.periods as period (period.key)}
				<li>
					<div class="period-head">
						<h2>
							{#if period.url}
								<a href={period.url} rel="external noopener" target="_blank">{period.title}</a>
							{:else}
								{period.title}
							{/if}
						</h2>
						{#if period.date && period.kind === 'release'}
							<time class="muted" datetime={period.date}>{formatDate(period.date)}</time>
						{/if}
					</div>
					<p class="headline">
						{period.headline}{#if period.breaking}
							<span class="chip breaking">
								{period.breaking}
								{period.breaking === 1 ? 'breaking change' : 'breaking changes'}
							</span>
						{/if}
					</p>

					{#each period.sections as section (section.category)}
						{#if section.category === 'maintenance'}
							<details class="section">
								<summary>
									{section.label} <span class="muted">({section.entries.length})</span>
								</summary>
								{@render entries(section.entries)}
							</details>
						{:else}
							<section class="section">
								<h3>{section.label}</h3>
								{@render entries(section.entries)}
							</section>
						{/if}
					{/each}
				</li>
			{/each}
		</ol>
		{#if data.hidden > 0}
			<p><a class="btn" href={allHref}>Show {data.hidden} older</a></p>
		{/if}
	{/if}

	<details class="settings">
		<summary class="muted">Change repository</summary>
		<form method="POST" action="?/link" use:enhance={syncEnhance} class="link-form">
			<div class="field">
				<label for="repo">GitHub repository</label>
				<input id="repo" name="repo" value={data.source.repo} autocomplete="off" required />
				{#if form?.errors?.repo}<p class="error">{form.errors.repo}</p>{/if}
			</div>
			<button class="btn primary" disabled={syncing}>Save and sync</button>
		</form>
		<form method="POST" action="?/unlink" use:enhance>
			<button class="btn danger">Stop following {data.source.repo}</button>
		</form>
	</details>
{/if}

{#snippet entries(list: HistoryEntry[])}
	<ul class="entries">
		{#each list as entry (entry.key)}
			<li>
				<p class="title">
					{#if entry.breaking}<span class="chip breaking">Breaking</span>{/if}
					{#if entry.scope}<span class="chip">{entry.scope}</span>{/if}
					<a href={entry.url} rel="external noopener" target="_blank">{entry.title}</a>
				</p>
				{#if entry.summary}<p class="summary muted">{entry.summary}</p>{/if}
				<p class="meta muted">{meta(entry)}</p>
			</li>
		{/each}
	</ul>
{/snippet}

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: calc(var(--space) * 2);
		margin-bottom: var(--space);
	}
	h1 {
		color: var(--tool);
	}
	.source {
		font-size: var(--step--1);
		margin: 0 0 calc(var(--space) * 3);
	}
	.problem {
		color: var(--danger);
		padding: calc(var(--space) * 2);
		margin: 0 0 calc(var(--space) * 3);
	}
	ul,
	ol {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.timeline {
		border-left: 2px solid var(--border-soft);
		margin-left: 6px;
		padding-left: calc(var(--space) * 3);
	}
	.timeline > li {
		padding-bottom: calc(var(--space) * 4);
	}
	.period-head {
		position: relative;
		display: flex;
		align-items: baseline;
		gap: var(--space);
	}
	.period-head::before {
		content: '';
		position: absolute;
		left: calc(var(--space) * -3 - 8px);
		top: 8px;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 3px var(--bg);
	}
	.period-head h2 {
		font-size: var(--step-1);
		margin: 0;
	}
	.period-head h2 a {
		color: var(--text);
	}
	.period-head .muted {
		font-size: var(--step--1);
	}
	.headline {
		margin: 2px 0 calc(var(--space) * 1.5);
		color: var(--muted);
	}
	.section {
		margin-top: calc(var(--space) * 1.5);
	}
	.section h3,
	.section summary {
		font-size: var(--step--1);
		font-weight: 700;
		color: var(--tool);
		margin: 0 0 6px;
	}
	details.section summary {
		cursor: pointer;
	}
	details.section[open] summary {
		margin-bottom: 6px;
	}
	.entries li + li {
		margin-top: calc(var(--space) * 1.25);
	}
	.entries p {
		margin: 0;
	}
	.title {
		font-weight: 600;
	}
	.title a {
		color: var(--text);
		text-decoration: none;
	}
	.title a:hover {
		text-decoration: underline;
	}
	.summary {
		max-width: 70ch;
	}
	.meta,
	.small {
		font-size: var(--step--1);
	}
	.chip {
		display: inline-block;
		margin-right: 4px;
		padding: 0 8px;
		border: 1px solid var(--border-soft);
		border-radius: 999px;
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--muted);
		vertical-align: 1px;
	}
	.chip.breaking {
		border-color: var(--danger);
		color: var(--danger);
	}
	.headline .chip {
		margin-left: var(--space);
	}
	.empty {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: var(--space);
	}
	.empty .sketch {
		width: 160px;
	}
	.empty p {
		margin: 0 0 var(--space);
		max-width: 52ch;
	}
	.link-form {
		display: grid;
		gap: var(--space);
		width: min(100%, 420px);
		text-align: left;
	}
	.link-form .field {
		margin-bottom: 0;
	}
	.settings {
		margin-top: calc(var(--space) * 4);
		border-top: 1px solid var(--border-soft);
		padding-top: calc(var(--space) * 2);
	}
	.settings summary {
		cursor: pointer;
		font-size: var(--step--1);
	}
	.settings form {
		margin-top: calc(var(--space) * 2);
	}
</style>
