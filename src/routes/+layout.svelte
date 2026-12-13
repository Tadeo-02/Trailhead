<script lang="ts">
	import { resolve } from '$app/paths';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<header>
	<div class="wrap bar">
		<a class="brand" href={resolve('/')}>Trailhead</a>
		<nav>
			<a href={resolve('/')}>Home</a>
			<a class="btn primary" href={resolve('/projects/new')}>New project</a>
		</nav>
	</div>
</header>

<main class="wrap">
	{@render children()}
</main>

<style>
	header {
		border-bottom: 1px solid var(--line);
		background: var(--card);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 60px;
	}
	.brand {
		font-family: var(--serif);
		font-size: 22px;
		font-weight: 700;
		text-decoration: none;
		color: var(--accent);
	}
	nav {
		display: flex;
		align-items: center;
		gap: 18px;
		font-size: 14px;
		font-weight: 600;
	}
	nav > a:not(.btn) {
		text-decoration: none;
		color: var(--muted);
	}
	main {
		padding-top: 36px;
		padding-bottom: 64px;
	}
</style>
