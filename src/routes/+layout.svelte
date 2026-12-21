<script lang="ts">
	import { resolve } from '$app/paths';
	import '@fontsource-variable/figtree';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import HeyMenu from '#lib/components/HeyMenu.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<header>
	<div class="wrap bar">
		<a class="brand" href={resolve('/')}>Trailhead</a>
		<nav>
			<a href={resolve('/')}>Home</a>
			<a href={resolve('/lineup')}>Lineup</a>
			{#if data.sync.health !== 'off'}
				<a
					class="sync"
					href={resolve('/sync')}
					title={data.sync.label}
					data-health={data.sync.health}
				>
					<span class="dot" aria-hidden="true"></span>Sync
				</a>
			{/if}
			<HeyMenu {...data.hey} />
			<a class="btn primary" href={resolve('/projects/new')}>New project</a>
		</nav>
	</div>
</header>

<main class="wrap">
	{@render children()}
</main>

<style>
	header {
		border-bottom: 1px solid var(--border-soft);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 64px;
	}
	.brand {
		font-size: var(--step-1);
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--text);
		text-decoration: none;
	}
	nav {
		display: flex;
		align-items: center;
		gap: calc(var(--space) * 2.5);
		font-size: var(--step--1);
		font-weight: 600;
	}
	nav > a:not(.btn) {
		color: var(--muted);
		text-decoration: none;
	}
	nav > a:not(.btn):hover {
		color: var(--text);
	}
	.sync {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--space) * 0.75);
	}
	.dot {
		width: calc(var(--space) * 0.75);
		height: calc(var(--space) * 0.75);
		border-radius: 999px;
		background: var(--success);
	}
	[data-health='pending'] .dot {
		background: var(--muted);
	}
	[data-health='error'] .dot {
		background: var(--danger);
	}
	main {
		padding-top: calc(var(--space) * 5);
		padding-bottom: calc(var(--space) * 8);
	}
</style>
