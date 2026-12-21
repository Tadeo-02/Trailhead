import { fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getStatus } from '#lib/server/sync/engine.ts';
import { appSync } from '#lib/server/sync/app.ts';
import { summarize } from '#lib/sync.ts';
import type { Actions, PageServerLoad } from './$types';
import { clientOf } from '#lib/server/sync/triggers.ts';

export const load: PageServerLoad = () => {
	const sync = appSync();
	const status = getStatus(clientOf(db));
	return {
		enabled: sync.enabled,
		summary: summarize({ ...status, enabled: sync.enabled }, new Date()),
		pending: status.pending,
		lastError: status.lastError,
		lastResult: status.lastResult,
		device: status.device
	};
};

export const actions: Actions = {
	now: async () => {
		try {
			return { result: await appSync().run() };
		} catch (error) {
			return fail(502, { error: error instanceof Error ? error.message : String(error) });
		}
	}
};
