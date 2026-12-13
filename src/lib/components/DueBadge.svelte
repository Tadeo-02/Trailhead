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
		font-size: 0.8rem;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: #eef0f3;
		color: #444;
		white-space: nowrap;
	}
	.overdue {
		background: #fde8e6;
		color: #a32116;
	}
	.today {
		background: #fff1d6;
		color: #8a5300;
	}
	.soon {
		background: #e6f0fd;
		color: #1d4f91;
	}
</style>
