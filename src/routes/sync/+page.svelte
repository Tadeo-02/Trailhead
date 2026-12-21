<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let syncing = $state(false);
</script>

<svelte:head>
	<title>Sync · Trailhead</title>
</svelte:head>

<section class="hero">
	<h1>Sync</h1>
	<p class="muted">
		Trailhead always works from the database on this computer, so everything stays instant. When an
		online database is set, changes are copied there in the background and changes from your other
		computers come back the same way.
	</p>
</section>

{#if data.enabled}
	<div class="panel">
		<p class="status" data-health={data.summary.health}>
			<span class="dot" aria-hidden="true"></span>{data.summary.label}
		</p>
		{#if data.lastError}
			<p class="error">Last try failed: {data.lastError}</p>
		{/if}
		{#if data.lastResult}
			<p class="muted">
				Last round sent {data.lastResult.pushed} and received {data.lastResult.pulled} changes{data
					.lastResult.skipped
					? `, and skipped ${data.lastResult.skipped} that clashed with a row here`
					: ''}.
			</p>
		{/if}
		<form
			method="POST"
			action="?/now"
			use:enhance={() => {
				syncing = true;
				return async ({ update }) => {
					await update();
					syncing = false;
				};
			}}
		>
			<button class="btn primary" disabled={syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
		</form>
		{#if form?.error}
			<p class="error">{form.error}</p>
		{/if}
		<p class="muted small">This computer: {data.device}</p>
	</div>
{:else}
	<div class="panel">
		<p class="status" data-health="off"><span class="dot" aria-hidden="true"></span>Sync is off</p>
		<p class="muted">
			To turn it on, create a free Turso database and put its URL and a token in
			<code>.env</code> as <code>SYNC_URL</code> and <code>SYNC_TOKEN</code>, then restart
			Trailhead. The README has the steps.
		</p>
	</div>
{/if}

<style>
	.hero {
		margin-bottom: calc(var(--space) * 4);
		max-width: 64ch;
	}
	.panel {
		display: grid;
		gap: calc(var(--space) * 2);
		justify-items: start;
		max-width: 64ch;
	}
	.status {
		display: flex;
		align-items: center;
		gap: var(--space);
		font-size: var(--step-1);
		font-weight: 700;
		margin: 0;
	}
	.dot {
		width: var(--space);
		height: var(--space);
		border-radius: 999px;
		background: var(--muted);
	}
	[data-health='ok'] .dot {
		background: var(--success);
	}
	[data-health='error'] .dot {
		background: var(--danger);
	}
	.error {
		color: var(--danger);
		margin: 0;
	}
	p {
		margin: 0;
	}
	.small {
		font-size: var(--step--1);
	}
</style>
