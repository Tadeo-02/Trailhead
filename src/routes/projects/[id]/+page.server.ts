import { db } from '#lib/server/db/index.ts';
import { hillActions } from '#lib/server/hill-actions.ts';
import { getHill } from '#lib/server/hill.ts';
import { formText, pinFromForm, projects } from '#lib/server/projects.ts';
import { moveTool } from '#lib/tools.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { project } = await parent();
	const todosOn = project.tools.some((t) => t.key === 'todos' && t.enabled);
	return { hill: todosOn ? getHill(db, params.id) : null };
};

export const actions: Actions = {
	pin: ({ request }) => pinFromForm(request),
	// Drag and drop sends the whole new order of the tiles on the page.
	reorder: async ({ request, params }) => {
		const form = await request.formData();
		projects.setToolOrder(params.id, form.getAll('order').map(String));
	},
	// The move buttons (and the no-JS fallback) shift one tool by one slot.
	move: async ({ request, params }) => {
		const [key, dir] = formText(await request.formData(), 'move').split(':');
		const project = projects.getProject(params.id);
		if (!project || (dir !== 'earlier' && dir !== 'later')) return;
		const shown = project.tools.filter((t) => t.enabled).map((t) => t.key as string);
		projects.setToolOrder(params.id, moveTool(shown, key, dir === 'earlier' ? -1 : 1));
	},
	...hillActions
};
