import { folderActions, loadFolder } from '#lib/server/docs-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => loadFolder(params.id, null);

export const actions: Actions = {
	newFolder: folderActions.newFolder,
	addLink: folderActions.addLink,
	upload: folderActions.upload
};
