<script lang="ts">
	import { enhance } from '$app/forms';

	let { id, pinned, action = '?/pin' }: { id: string; pinned: boolean; action?: string } = $props();
</script>

<form method="POST" {action} use:enhance>
	<input type="hidden" name="id" value={id} />
	<input type="hidden" name="pinned" value={pinned ? 'false' : 'true'} />
	<button
		class="pin"
		class:on={pinned}
		aria-pressed={pinned}
		title={pinned ? 'Unpin from Home' : 'Pin to Home'}
	>
		<span aria-hidden="true">★</span>
		<span class="label">{pinned ? 'Pinned' : 'Pin'}</span>
	</button>
</form>

<style>
	.pin {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border: 0;
		background: none;
		padding: 4px 6px;
		border-radius: var(--radius-sm);
		font: inherit;
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--muted);
		cursor: pointer;
	}
	.pin:hover {
		background: var(--surface-raised);
	}
	.pin.on {
		color: var(--pin);
	}
</style>
