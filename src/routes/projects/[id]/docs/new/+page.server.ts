import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createDoc, getFolder, getFolderPath } from '#lib/server/docs.ts';
import { formValues, parseDocForm } from '#lib/docs.ts';
import type { Actions, PageServerLoad } from './$types';

function folderOf(projectId: string, url: URL): string | null {
	const id = url.searchParams.get('folder');
	return id && getFolder(db, projectId, id) ? id : null;
}

export const load: PageServerLoad = ({ params, url }) => {
	const folderId = folderOf(params.id, url);
	return { path: folderId ? getFolderPath(db, params.id, folderId) : [] };
};

export const actions: Actions = {
	default: async ({ request, params, url }) => {
		const form = await request.formData();
		const parsed = parseDocForm(form);
		if (!parsed.ok)
			return fail(400, { errors: parsed.errors, values: formValues(form, ['title', 'body']) });
		const doc = createDoc(db, params.id, folderOf(params.id, url), parsed.data);
		redirect(303, `/projects/${params.id}/docs/items/${doc.id}`);
	}
};
