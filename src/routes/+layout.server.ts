import { db } from '#lib/server/db/index.ts';
import { getHey } from '#lib/server/hey.ts';
import { heyMenu } from '#lib/server/hey-view.ts';
import { appSync } from '#lib/server/sync/app.ts';
import { clientOf } from '#lib/server/sync/triggers.ts';
import { syncHeader } from '#lib/server/sync/view.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const now = new Date();
	return {
		hey: heyMenu(getHey(db, now), now),
		sync: syncHeader(clientOf(db), appSync(), now)
	};
};
