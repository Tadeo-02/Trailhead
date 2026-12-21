import { db } from '#lib/server/db/index.ts';
import { getHey } from '#lib/server/hey.ts';
import { heyMenu } from '#lib/server/hey-view.ts';
import { getStatus } from '#lib/server/sync/engine.ts';
import { appSync } from '#lib/server/sync/app.ts';
import { summarize } from '#lib/sync.ts';
import type { LayoutServerLoad } from './$types';
import { clientOf } from '#lib/server/sync/triggers.ts';

export const load: LayoutServerLoad = () => {
	const now = new Date();
	const enabled = appSync().enabled;
	return {
		hey: heyMenu(getHey(db, now), now),
		sync: summarize({ ...getStatus(clientOf(db)), enabled }, now)
	};
};
