import { db } from '#lib/server/db/index.ts';
import { getLineup } from '#lib/server/lineup.ts';
import { LINEUP_STEP_WEEKS, lineupWindow, parseFrom } from '#lib/lineup.ts';
import { addDays, localIsoDate } from '#lib/todos.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const today = localIsoDate();
	const from = parseFrom(url.searchParams.get('from'), today);
	const win = lineupWindow(from);
	return {
		today,
		win,
		earlier: addDays(from, -7 * LINEUP_STEP_WEEKS),
		later: addDays(from, 7 * LINEUP_STEP_WEEKS),
		lineup: getLineup(db, win)
	};
};
