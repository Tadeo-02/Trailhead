import { fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { appSync } from '#lib/server/sync/app.ts';
import { clientOf } from '#lib/server/sync/triggers.ts';
import { syncNow, syncPage } from '#lib/server/sync/view.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => syncPage(clientOf(db), appSync(), new Date());

export const actions: Actions = {
	now: async () => {
		const outcome = await syncNow(appSync());
		return 'error' in outcome ? fail(502, outcome) : outcome;
	}
};
