<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAskedOn } from '#lib/checkins.ts';
	import type { DueCheckin } from '#lib/server/checkins.ts';

	let { items, today }: { items: DueCheckin[]; today: string } = $props();
</script>

<h2>Check-ins to answer</h2>
<ul>
	{#each items as item (item.questionId)}
		<li>
			<a
				class="prompt"
				href={resolve('/projects/[id]/checkins/[questionId]', {
					id: item.projectId,
					questionId: item.questionId
				})}
			>
				{item.prompt}
			</a>
			<span class="where muted">
				<a href={resolve('/projects/[id]/checkins', { id: item.projectId })}>{item.projectName}</a>
				· {item.dueOn === today ? 'today' : `asked ${formatAskedOn(item.dueOn, today)}`}
			</span>
		</li>
	{/each}
</ul>

<style>
	h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 1.5);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 4px calc(var(--space) * 1.5);
		align-items: baseline;
		padding: 10px 16px;
	}
	li + li {
		border-top: 1px solid var(--border-soft);
	}
	li::before {
		content: '';
		align-self: center;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--accent);
	}
	.prompt {
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
	}
	.prompt:hover {
		text-decoration: underline;
	}
	.where {
		font-size: var(--step--1);
	}
	.where a {
		color: inherit;
	}
</style>
