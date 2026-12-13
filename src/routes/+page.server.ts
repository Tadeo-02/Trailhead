import { db } from '#lib/server/db/index.ts';
import { getDueCheckins } from '#lib/server/checkins.ts';
import { pinFromForm, projects } from '#lib/server/projects.ts';
import { getUpcomingTodos } from '#lib/server/todos.ts';
import { addDays, localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const all = projects.listProjects();
	const today = localIsoDate();
	return {
		pinned: all.filter((p) => p.pinned),
		others: all.filter((p) => !p.pinned),
		today,
		upcomingTodos: getUpcomingTodos(db, { until: addDays(today, 14) }),
		dueCheckins: getDueCheckins(db, today)
	};
};

export const actions: Actions = {
	pin: ({ request }) => pinFromForm(request)
};
