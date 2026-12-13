import { db } from '#lib/server/db/index.ts';
import { getHey } from '#lib/server/hey.ts';
import { heyMenu } from '#lib/server/hey-view.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const now = new Date();
	return { hey: heyMenu(getHey(db, now), now) };
};
