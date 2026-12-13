<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import HeyKind from './HeyKind.svelte';
	import type { HeyRow } from '#lib/hey.ts';

	let {
		unread,
		pausedUntil,
		preview
	}: { unread: number; pausedUntil: string | null; preview: HeyRow[] } = $props();

	let menu: HTMLElement | undefined = $state();
	const close = () => menu?.hidePopover();
</script>

<button
	type="button"
	class="hey"
	class:has-new={unread > 0 && !pausedUntil}
	popovertarget="hey-menu"
	aria-label={pausedUntil
		? `Hey! Alerts paused until ${pausedUntil}`
		: unread
			? `Hey! ${unread} new`
			: 'Hey! Nothing new'}
>
	Hey!
	{#if pausedUntil}
		<span class="paused" aria-hidden="true">zz</span>
	{:else if unread}
		<span class="count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>
	{/if}
</button>

<div id="hey-menu" class="menu" popover bind:this={menu}>
	<div class="head">
		<h2>Hey!</h2>
		{#if unread}
			<form method="POST" action="{resolve('/hey')}?/readAll" use:enhance>
				<button class="link">Mark all read</button>
			</form>
		{/if}
	</div>

	{#if pausedUntil}
		<p class="note muted">Alerts paused until {pausedUntil}. New things still land here.</p>
	{/if}

	{#if preview.length}
		<ul>
			{#each preview as item (item.key)}
				<li>
					<form
						method="POST"
						action="{resolve('/hey')}?/open"
						use:enhance={() => {
							close();
						}}
					>
						<input type="hidden" name="key" value={item.key} />
						<button class="item">
							<HeyKind kind={item.kind} />
							<span class="title">{item.title}</span>
							<span class="meta muted">{item.projectName} · {item.detail}</span>
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty muted">You're all caught up.</p>
	{/if}

	<a class="all" href={resolve('/hey')} onclick={close}>
		{unread > preview.length ? `See all ${unread} new` : 'Open Hey!'}
	</a>
</div>

<style>
	.hey {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--muted);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.hey:hover,
	.hey.has-new {
		color: var(--text);
	}
	.count {
		min-width: 20px;
		padding: 0 6px;
		border-radius: 999px;
		background: var(--tool);
		color: var(--accent-ink);
		font-size: 0.75rem;
		font-weight: 750;
		line-height: 20px;
		text-align: center;
	}
	.paused {
		color: var(--muted);
		font-style: italic;
		letter-spacing: 0.05em;
	}
	.menu {
		position: fixed;
		inset: 64px max(calc(var(--space) * 2), calc((100vw - 1000px) / 2 + var(--space) * 3)) auto auto;
		width: min(400px, calc(100vw - var(--space) * 4));
		max-height: calc(100vh - 96px);
		overflow-y: auto;
		margin: 0;
		padding: calc(var(--space) * 2);
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: var(--space);
	}
	.head h2 {
		font-size: var(--step-1);
		color: var(--tool);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.note,
	.empty {
		margin: 0 0 var(--space);
		font-size: var(--step--1);
	}
	.empty {
		padding: calc(var(--space) * 2) 0;
		text-align: center;
	}
	ul {
		list-style: none;
		margin: 0 calc(var(--space) * -1);
		padding: 0;
	}
	form {
		margin: 0;
	}
	.item {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: var(--space);
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.item:hover {
		border-color: var(--border);
		background: var(--surface-raised);
	}
	.title {
		font-weight: 650;
		overflow-wrap: anywhere;
	}
	.meta {
		font-size: var(--step--1);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.all {
		display: block;
		margin-top: var(--space);
		padding-top: var(--space);
		border-top: 1px solid var(--border-soft);
		font-size: var(--step--1);
		font-weight: 600;
		text-align: center;
	}
</style>
