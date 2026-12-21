// Runs sync in the background of the web app: on start, then every few seconds.
import type { Database } from 'better-sqlite3';
import { createClient } from '@libsql/client';
import { checkSchema, syncOnce, type SyncResult } from './engine';
import { libsqlRemote, type Remote } from './remote';
import { installTriggers, uninstallTriggers } from './triggers';

export interface SyncConfig {
	url: string;
	token: string;
	intervalSeconds: number;
}

export interface SyncRunner {
	enabled: boolean;
	/** Sync now; joins a sync that's already running instead of starting a second one. */
	run(): Promise<SyncResult>;
	stop(): void;
}

/** Start background sync, or switch change tracking off when no online database is set. */
export function startSync(client: Database, config: SyncConfig, remote?: Remote): SyncRunner {
	if (!config.url) {
		uninstallTriggers(client);
		return {
			enabled: false,
			run: () => Promise.reject(new Error('Sync is off: set SYNC_URL in .env.')),
			stop: () => {}
		};
	}
	installTriggers(client);
	checkSchema(client);
	const online =
		remote ?? libsqlRemote(createClient({ url: config.url, authToken: config.token || undefined }));

	let running: Promise<SyncResult> | null = null;
	const run = () =>
		(running ??= syncOnce(client, online).finally(() => {
			running = null;
		}));
	// Failures are saved for the status page; the next round tries again.
	const tick = () => void run().catch(() => {});
	tick();
	const timer = setInterval(tick, config.intervalSeconds * 1000);
	timer.unref();
	return { enabled: true, run, stop: () => clearInterval(timer) };
}
