import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { deleteEntry, getEntry, updateEntry } from '#lib/server/schedule.ts';
import { parseEntryForm } from '#lib/schedule.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const entry = getEntry(db, params.id, params.entryId);
	if (!entry) error(404, 'Not on this schedule');
	return { entry };
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseEntryForm(form);
		if (!parsed.ok) {
			return fail(400, { update: { errors: parsed.errors, values: Object.fromEntries(form) } });
		}
		if (!updateEntry(db, params.id, params.entryId, parsed.data))
			error(404, 'Not on this schedule');
		return { update: { saved: true } };
	},
	delete: ({ params }) => {
		const entry = getEntry(db, params.id, params.entryId);
		if (!entry || !deleteEntry(db, params.id, params.entryId)) error(404, 'Not on this schedule');
		redirect(303, `/projects/${params.id}/schedule?month=${entry.startsOn.slice(0, 7)}`);
	}
};
