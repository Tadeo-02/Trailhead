<script lang="ts">
	import type { HeyKind } from '#lib/hey.ts';

	let { kind }: { kind: HeyKind } = $props();

	const LABELS: Record<HeyKind, string> = {
		overdue: 'Overdue',
		due: 'Due today',
		event: 'Today',
		milestone: 'Milestone',
		comment: 'Comment',
		checkin: 'Check-in'
	};
</script>

<span class="kind {kind}">{LABELS[kind]}</span>

<style>
	.kind {
		display: inline-block;
		font-size: var(--step--1);
		font-weight: 650;
		white-space: nowrap;
	}
	.overdue {
		color: var(--danger);
	}
	.due,
	.milestone {
		color: var(--pin);
	}
	.event,
	.checkin {
		color: var(--accent);
	}
	.comment {
		color: var(--tool);
	}
</style>
