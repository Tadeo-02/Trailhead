import { folderActions, loadFolder } from '#lib/server/docs-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => loadFolder(params.id, params.folderId);

export const actions: Actions = folderActions;
