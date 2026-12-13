<script lang="ts">
	import UpcomingTodos from '#lib/components/UpcomingTodos.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Trailhead</title>
</svelte:head>

<main>
	<h1>Trailhead</h1>
	<p>Your personal project HQ. Projects, to-dos, messages and more are on the way.</p>
	<UpcomingTodos items={data.upcomingTodos} today={data.today} />
</main>
