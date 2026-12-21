// Plain-language summary of the online sync, for the header and the Sync page.

export type SyncHealth = 'off' | 'ok' | 'pending' | 'error';

export interface SyncSummary {
	health: SyncHealth;
	/** e.g. "Synced 3 min ago", "2 changes waiting", "Can't reach the online database". */
	label: string;
}

/** "just now", "5 min ago", "2 h ago", or "3 days ago". */
export function ago(then: Date, now: Date): string {
	const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes} min ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} h ago`;
	const days = Math.floor(hours / 24);
	return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function summarize(
	status: { enabled: boolean; pending: number; lastSyncAt: Date | null; lastError: string | null },
	now: Date
): SyncSummary {
	if (!status.enabled) return { health: 'off', label: 'Sync is off' };
	if (status.lastError) return { health: 'error', label: "Can't reach the online database" };
	if (!status.lastSyncAt) return { health: 'pending', label: 'Not synced yet' };
	const synced = `Synced ${ago(status.lastSyncAt, now)}`;
	if (status.pending > 0)
		return {
			health: 'pending',
			label: `${synced} · ${status.pending} change${status.pending === 1 ? '' : 's'} waiting`
		};
	return { health: 'ok', label: synced };
}
