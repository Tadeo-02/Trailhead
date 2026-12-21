// What the header and the Sync page show, built from the runner and sync_state.
import type { Database } from 'better-sqlite3';
import { summarize, type SyncSummary } from '#lib/sync.ts';
import { getStatus, type SyncResult } from './engine';
import type { SyncRunner } from './runner';

export function syncHeader(client: Database, runner: SyncRunner, now: Date): SyncSummary {
	return summarize({ ...getStatus(client), enabled: runner.enabled }, now);
}

export function syncPage(client: Database, runner: SyncRunner, now: Date) {
	const status = getStatus(client);
	return {
		enabled: runner.enabled,
		summary: summarize({ ...status, enabled: runner.enabled }, now),
		pending: status.pending,
		lastError: status.lastError,
		lastResult: status.lastResult,
		device: status.device
	};
}

/** Run a sync for the "Sync now" button, turning a failure into a message for the page. */
export async function syncNow(
	runner: SyncRunner
): Promise<{ result: SyncResult } | { error: string }> {
	try {
		return { result: await runner.run() };
	} catch (error) {
		return { error: (error as Error).message };
	}
}
