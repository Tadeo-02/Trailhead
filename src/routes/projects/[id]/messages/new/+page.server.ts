import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createMessage } from '#lib/server/messages.ts';
import { messageFormValues, parseMessageForm } from '#lib/messages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	// Starting from a filtered board preselects that category.
	return { categoryId: url.searchParams.get('category') };
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseMessageForm(form);
		if (!parsed.ok) {
			return fail(400, { errors: parsed.errors, values: messageFormValues(form) });
		}
		const msg = createMessage(db, params.id, parsed.data);
		redirect(303, `/projects/${params.id}/messages/${msg.id}`);
	}
};
