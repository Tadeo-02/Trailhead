// Loads and form actions shared by the Docs & Files top level and its folder pages.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { UPLOADS_DIR } from '$app/env/private';
import { db } from './db';
import {
	createFile,
	createFolder,
	createLink,
	deleteFolder,
	getFolder,
	getFolderContents,
	getFolderPath,
	getFolderTree,
	moveFolder,
	renameFolder
} from './docs';
import { removeUploads, saveUpload } from './docs-storage';
import {
	MAX_UPLOAD_BYTES,
	formatSize,
	formValues,
	parseFolderForm,
	parseLinkForm,
	titleFromFileName
} from '#lib/docs.ts';

type Event = RequestEvent<{ id: string; folderId?: string }>;

/** The folder a page shows: the one in the URL, or null for the top level (404 if it's not there). */
function currentFolderId({ params }: Event): string | null {
	if (!params.folderId) return null;
	if (!getFolder(db, params.id, params.folderId)) error(404, 'Folder not found');
	return params.folderId;
}

export function loadFolder(projectId: string, folderId: string | null) {
	const folder = (folderId && getFolder(db, projectId, folderId)) || null;
	if (folderId && !folder) error(404, 'Folder not found');
	return {
		folder,
		path: folderId ? getFolderPath(db, projectId, folderId) : [],
		tree: getFolderTree(db, projectId),
		...getFolderContents(db, projectId, folderId)
	};
}

function folderHref(projectId: string, folderId: string | null): string {
	return folderId
		? `/projects/${projectId}/docs/folders/${folderId}`
		: `/projects/${projectId}/docs`;
}

function target(form: FormData): string | null {
	const value = form.get('parentId');
	return typeof value === 'string' && value ? value : null;
}

export const folderActions = {
	newFolder: async (event: Event) => {
		const folderId = currentFolderId(event);
		const form = await event.request.formData();
		const parsed = parseFolderForm(form);
		if (!parsed.ok) return fail(400, { newFolder: { errors: parsed.errors } });
		const folder = createFolder(db, event.params.id, folderId, parsed.data.name);
		return { newFolder: { created: folder.id } };
	},

	addLink: async (event: Event) => {
		const folderId = currentFolderId(event);
		const form = await event.request.formData();
		const parsed = parseLinkForm(form);
		if (!parsed.ok) {
			return fail(400, {
				addLink: { errors: parsed.errors, values: formValues(form, ['title', 'url', 'body']) }
			});
		}
		const link = createLink(db, event.params.id, folderId, parsed.data);
		return { addLink: { added: link.id } };
	},

	upload: async (event: Event) => {
		const folderId = currentFolderId(event);
		const form = await event.request.formData();
		const files = form
			.getAll('files')
			.filter((f): f is File => f instanceof File && f.name !== '' && f.size > 0);
		if (files.length === 0) return fail(400, { upload: { error: 'Choose at least one file.' } });
		const tooBig = files.find((f) => f.size > MAX_UPLOAD_BYTES);
		if (tooBig) {
			return fail(400, {
				upload: {
					error: `${tooBig.name} is ${formatSize(tooBig.size)}; files can be up to ${formatSize(MAX_UPLOAD_BYTES)}.`
				}
			});
		}
		const added: string[] = [];
		for (const file of files) {
			const id = crypto.randomUUID();
			await saveUpload(UPLOADS_DIR, event.params.id, id, file);
			try {
				createFile(db, event.params.id, folderId, {
					id,
					title: titleFromFileName(file.name),
					fileName: file.name,
					mimeType: file.type || 'application/octet-stream',
					size: file.size
				});
			} catch (e) {
				await removeUploads(UPLOADS_DIR, event.params.id, [id]);
				throw e;
			}
			added.push(id);
		}
		return { upload: { added: added.length } };
	},

	renameFolder: async (event: Event) => {
		const folderId = currentFolderId(event);
		if (!folderId) error(404, 'Folder not found');
		const parsed = parseFolderForm(await event.request.formData());
		if (!parsed.ok) return fail(400, { renameFolder: { errors: parsed.errors } });
		renameFolder(db, event.params.id, folderId, parsed.data.name);
		return { renameFolder: { saved: true } };
	},

	moveFolder: async (event: Event) => {
		const folderId = currentFolderId(event);
		if (!folderId) error(404, 'Folder not found');
		if (!moveFolder(db, event.params.id, folderId, target(await event.request.formData()))) {
			return fail(400, { moveFolder: { error: 'A folder can’t go inside itself.' } });
		}
		return { moveFolder: { saved: true } };
	},

	deleteFolder: async (event: Event) => {
		const folderId = currentFolderId(event);
		if (!folderId) error(404, 'Folder not found');
		const parentId = getFolder(db, event.params.id, folderId)?.parentId ?? null;
		const files = deleteFolder(db, event.params.id, folderId) ?? [];
		await removeUploads(
			UPLOADS_DIR,
			event.params.id,
			files.map((f) => f.id)
		);
		redirect(303, folderHref(event.params.id, parentId));
	}
};

export { folderHref };
