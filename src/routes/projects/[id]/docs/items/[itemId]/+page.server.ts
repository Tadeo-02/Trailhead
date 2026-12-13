import { error, fail, redirect } from '@sveltejs/kit';
import { UPLOADS_DIR } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { deleteItem, getFolderPath, getFolderTree, getItem, moveItem } from '#lib/server/docs.ts';
import { folderHref } from '#lib/server/docs-actions.ts';
import { removeUploads } from '#lib/server/docs-storage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const item = getItem(db, params.id, params.itemId);
	if (!item) error(404, 'Not found');
	return {
		item,
		path: item.folderId ? getFolderPath(db, params.id, item.folderId) : [],
		tree: getFolderTree(db, params.id)
	};
};

export const actions: Actions = {
	move: async ({ request, params }) => {
		const value = (await request.formData()).get('folderId');
		const folderId = typeof value === 'string' && value ? value : null;
		if (!moveItem(db, params.id, params.itemId, folderId)) {
			return fail(400, { move: { error: 'That folder isn’t there any more.', saved: false } });
		}
		return { move: { error: null, saved: true } };
	},
	delete: async ({ params }) => {
		const item = deleteItem(db, params.id, params.itemId);
		if (!item) error(404, 'Not found');
		if (item.kind === 'file') await removeUploads(UPLOADS_DIR, params.id, [item.id]);
		redirect(303, folderHref(params.id, item.folderId));
	}
};
