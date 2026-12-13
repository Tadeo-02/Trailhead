import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { hillActions } from '#lib/server/hill-actions.ts';
import { getHill, getHillHistory } from '#lib/server/hill.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { project } = await parent();
	if (!project.tools.some((t) => t.key === 'todos' && t.enabled)) {
		error(404, 'Hill charts need To-dos, which is switched off for this project');
	}
	return { hill: getHill(db, params.id), history: getHillHistory(db, params.id) };
};

export const actions: Actions = hillActions;
