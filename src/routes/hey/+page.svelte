<script lang="ts">
	import { enhance } from '$app/forms';
	import HeyKind from '#lib/components/HeyKind.svelte';
	import type { HeyRow } from '#lib/hey.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Hey! · Trailhead</title>
</svelte:head>

{#snippet row(item: HeyRow)}
	<li class:read={item.read}>
		<form method="POST" action="?/open" use:enhance class="open">
			<input type="hidden" name="key" value={item.key} />
			<button class="item">
				<HeyKind kind={item.kind} />
				<span class="title">{item.title}</span>
				<span class="meta muted">{item.projectName} · {item.detail}</span>
			</button>
		</form>
		<form method="POST" action={item.read ? '?/unread' : '?/read'} use:enhance>
			<input type="hidden" name="key" value={item.key} />
			<button class="link">{item.read ? 'Mark unread' : 'Mark read'}</button>
		</form>
	</li>
{/snippet}

<section class="hero">
	<h1>Hey!</h1>
	<p class="muted">
		Everything that wants your attention: due to-dos, today's schedule, new comments and check-ins.
	</p>
</section>

<div class="layout">
	<div class="inbox">
		<div class="head">
			<h2>New for you</h2>
			{#if data.unread.length}
				<form method="POST" action="?/readAll" use:enhance>
					<button class="btn">Mark all read</button>
				</form>
			{/if}
		</div>
		{#if data.unread.length}
			<ul>
				{#each data.unread as item (item.key)}{@render row(item)}{/each}
			</ul>
		{:else}
			<p class="empty muted">You're all caught up.</p>
		{/if}

		{#if data.earlier.length}
			<h2 class="earlier">Seen</h2>
			<ul>
				{#each data.earlier as item (item.key)}{@render row(item)}{/each}
			</ul>
		{/if}
	</div>

	<aside class="panel focus">
		<h2>Focus</h2>
		{#if data.pausedUntil}
			<p class="status">
				Alerts are paused until <strong>{data.pausedUntil}</strong>. The Hey! badge stays quiet, and
				everything still lands here.
			</p>
			{#if data.manualPause}
				<form method="POST" action="?/resume" use:enhance>
					<button class="btn">Turn alerts back on</button>
				</form>
			{/if}
		{:else}
			<p class="status muted">Pause the Hey! badge while you focus.</p>
			<form method="POST" action="?/pause" use:enhance class="pause">
				{#each data.pauseOptions as option (option.value)}
					<button class="btn" name="for" value={option.value}>{option.label}</button>
				{/each}
			</form>
			{#if form?.pause?.error}<p class="error">{form.pause.error}</p>{/if}
		{/if}

		<h3>Quiet hours</h3>
		<p class="muted small">Every day, alerts pause on their own between these times.</p>
		<form method="POST" action="?/quiet" use:enhance class="quiet">
			<label class="check">
				<input type="checkbox" name="enabled" checked={data.settings.quietEnabled} />
				Pause alerts outside working hours
			</label>
			<div class="times">
				<div class="field">
					<label for="quiet-start">From</label>
					<input id="quiet-start" type="time" name="start" value={data.settings.quietStart} />
				</div>
				<div class="field">
					<label for="quiet-end">Until</label>
					<input id="quiet-end" type="time" name="end" value={data.settings.quietEnd} />
				</div>
			</div>
			<label class="check">
				<input type="checkbox" name="weekends" checked={data.settings.quietWeekends} />
				And all weekend
			</label>
			{#if form?.quiet?.error}<p class="error">{form.quiet.error}</p>{/if}
			<div class="save">
				<button class="btn primary">Save quiet hours</button>
				{#if form?.quiet?.saved}<span class="saved">Saved</span>{/if}
			</div>
		</form>
	</aside>
</div>

<style>
	.hero {
		text-align: center;
		margin-bottom: calc(var(--space) * 5);
	}
	.hero p {
		margin: var(--space) 0 0;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: calc(var(--space) * 4);
		align-items: start;
	}
	@media (max-width: 800px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
	h2 {
		font-size: var(--step-1);
		color: var(--tool);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: calc(var(--space) * 1.5);
	}
	.earlier {
		margin: calc(var(--space) * 4) 0 calc(var(--space) * 1.5);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
	}
	li {
		display: flex;
		align-items: center;
		gap: calc(var(--space) * 2);
		padding-right: calc(var(--space) * 2);
	}
	li + li {
		border-top: 1px solid var(--border-soft);
	}
	form {
		margin: 0;
	}
	.open {
		flex: 1;
		min-width: 0;
	}
	.item {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: calc(var(--space) * 1.5) calc(var(--space) * 2);
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.item:hover .title {
		text-decoration: underline;
	}
	.title {
		font-weight: 650;
		overflow-wrap: anywhere;
	}
	.meta {
		font-size: var(--step--1);
		overflow-wrap: anywhere;
	}
	.read .title {
		font-weight: 500;
		color: var(--muted);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--muted);
		font: 600 var(--step--1) / 1.4 var(--font);
		white-space: nowrap;
		cursor: pointer;
	}
	.link:hover {
		color: var(--accent);
	}
	.empty {
		margin: 0;
		padding: calc(var(--space) * 4);
		border: 1px dashed var(--border-soft);
		border-radius: var(--radius);
		text-align: center;
	}
	.focus {
		padding: calc(var(--space) * 2.5);
	}
	.focus h3 {
		margin-top: calc(var(--space) * 3);
		padding-top: calc(var(--space) * 2.5);
		border-top: 1px solid var(--border-soft);
		font-size: var(--step-0);
	}
	.status {
		margin: var(--space) 0 calc(var(--space) * 1.5);
		font-size: var(--step--1);
	}
	.small {
		margin: 4px 0 calc(var(--space) * 1.5);
		font-size: var(--step--1);
	}
	.pause {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space);
	}
	.times {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: calc(var(--space) * 1.5);
		margin-top: calc(var(--space) * 1.5);
	}
	.times .field {
		min-width: 0;
		margin-bottom: calc(var(--space) * 1.5);
	}
	.times input {
		width: 100%;
		min-width: 0;
		padding-inline: var(--space);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--space);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.check input {
		accent-color: var(--accent);
	}
	.save {
		display: flex;
		align-items: center;
		gap: calc(var(--space) * 1.5);
		margin-top: calc(var(--space) * 2);
	}
	.saved {
		color: var(--success);
		font-size: var(--step--1);
		font-weight: 600;
	}
</style>
