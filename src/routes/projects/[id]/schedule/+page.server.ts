import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	createEntry,
	getDueTodos,
	getEntriesInRange,
	getUpcomingEntries
} from '#lib/server/schedule.ts';
import { isMonth, monthGrid, parseEntryForm } from '#lib/schedule.ts';
import { isIsoDate, localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const today = localIsoDate();
	const asked = url.searchParams.get('month') ?? '';
	const month = isMonth(asked) ? asked : today.slice(0, 7);
	const weeks = monthGrid(month);
	const from = weeks[0][0];
	const to = weeks.at(-1)!.at(-1)!;
	const newOn = url.searchParams.get('new');

	return {
		month,
		weeks,
		entries: getEntriesInRange(db, params.id, from, to),
		todos: getDueTodos(db, params.id, { from, to }),
		upcoming: getUpcomingEntries(db, params.id, today, 5),
		newOn: newOn !== null ? (isIsoDate(newOn) ? newOn : today) : null,
		feedPath: `/projects/${params.id}/schedule.ics`
	};
};

export const actions: Actions = {
	create: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseEntryForm(form);
		if (!parsed.ok) {
			return fail(400, { create: { errors: parsed.errors, values: Object.fromEntries(form) } });
		}
		const entry = createEntry(db, params.id, parsed.data);
		redirect(303, `/projects/${params.id}/schedule?month=${entry.startsOn.slice(0, 7)}`);
	}
};
