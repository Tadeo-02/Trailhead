import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	getFolderPath,
	getItem,
	updateDoc,
	updateFileDetails,
	updateLink
} from '#lib/server/docs.ts';
import { formValues, parseDocForm, parseFileDetailsForm, parseLinkForm } from '#lib/docs.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const item = getItem(db, params.id, params.itemId);
	if (!item) error(404, 'Not found');
	return { item, path: item.folderId ? getFolderPath(db, params.id, item.folderId) : [] };
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const item = getItem(db, params.id, params.itemId);
		if (!item) error(404, 'Not found');
		const form = await request.formData();
		const values = formValues(form, ['title', 'body', 'url']);
		if (item.kind === 'doc') {
			const parsed = parseDocForm(form);
			if (!parsed.ok) return fail(400, { errors: parsed.errors, values });
			updateDoc(db, params.id, item.id, parsed.data);
		} else if (item.kind === 'link') {
			const parsed = parseLinkForm(form);
			if (!parsed.ok) return fail(400, { errors: parsed.errors, values });
			updateLink(db, params.id, item.id, parsed.data);
		} else {
			const parsed = parseFileDetailsForm(form);
			if (!parsed.ok) return fail(400, { errors: parsed.errors, values });
			updateFileDetails(db, params.id, item.id, parsed.data);
		}
		redirect(303, `/projects/${params.id}/docs/items/${item.id}`);
	}
};
