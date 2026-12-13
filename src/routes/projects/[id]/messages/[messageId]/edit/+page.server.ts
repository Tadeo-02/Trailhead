import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getMessage, updateMessage } from '#lib/server/messages.ts';
import { messageFormValues, parseMessageForm } from '#lib/messages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const msg = getMessage(db, params.id, params.messageId);
	if (!msg) error(404, 'Message not found');
	return { message: msg };
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseMessageForm(form);
		if (!parsed.ok) {
			return fail(400, { errors: parsed.errors, values: messageFormValues(form) });
		}
		if (!updateMessage(db, params.id, params.messageId, parsed.data))
			error(404, 'Message not found');
		redirect(303, `/projects/${params.id}/messages/${params.messageId}`);
	}
};
