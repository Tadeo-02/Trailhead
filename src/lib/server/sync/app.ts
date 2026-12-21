// The web app's sync runner, started from src/hooks.server.ts.
import { SYNC_INTERVAL, SYNC_TOKEN, SYNC_URL } from '$app/env/private';
import { db } from '../db/index';
import { startSync, type SyncRunner } from './runner';
import { clientOf } from './triggers';

let runner: SyncRunner | undefined;

export function appSync(): SyncRunner {
	return (runner ??= startSync(clientOf(db), {
		url: SYNC_URL,
		token: SYNC_TOKEN,
		intervalSeconds: SYNC_INTERVAL
	}));
}
