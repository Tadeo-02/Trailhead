import { db } from '#lib/server/db/index.ts';
import { getUpcomingTodos } from '#lib/server/todos.ts';
import { addDays, localIsoDate } from '#lib/todos.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const today = localIsoDate();
	return { today, upcomingTodos: getUpcomingTodos(db, { until: addDays(today, 14) }) };
};
