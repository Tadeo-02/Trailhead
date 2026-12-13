<script lang="ts">
	import { dueStatus, formatDue } from '#lib/todos.ts';

	let { dueOn, today, done = false }: { dueOn: string; today: string; done?: boolean } = $props();

	const status = $derived(done ? 'later' : dueStatus(dueOn, today));
</script>

<time class="due {status}" datetime={dueOn} title={dueOn}>
	{status === 'overdue' ? 'Overdue · ' : ''}{formatDue(dueOn, today)}
</time>

<style>
	.due {
		font-size: var(--step--1);
		font-weight: 600;
		padding: 1px 10px;
		border-radius: 999px;
		border: 1px solid var(--border-soft);
		color: var(--muted);
		white-space: nowrap;
	}
	.overdue {
		color: var(--danger);
		border-color: currentColor;
	}
	.today {
		color: var(--tool);
		border-color: currentColor;
	}
	.soon {
		color: var(--accent);
	}
</style>
