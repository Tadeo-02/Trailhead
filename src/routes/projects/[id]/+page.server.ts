import { db } from '#lib/server/db/index.ts';
import { hillActions } from '#lib/server/hill-actions.ts';
import { getHill } from '#lib/server/hill.ts';
import { pinFromForm } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { project } = await parent();
	const todosOn = project.tools.some((t) => t.key === 'todos' && t.enabled);
	return { hill: todosOn ? getHill(db, params.id) : null };
};

export const actions: Actions = {
	pin: ({ request }) => pinFromForm(request),
	...hillActions
};
