import { error, fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { hillActions } from '#lib/server/hill-actions.ts';
import { getHill } from '#lib/server/hill.ts';
import { parseHillPlacement } from '#lib/hill.ts';
import { parseMoveForm, parseOrderForm, pinFromForm, projects } from '#lib/server/projects.ts';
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
		projects.setToolOrder(params.id, parseOrderForm(await request.formData()));
	},
	// The move buttons (and the no-JS fallback) shift one tool by one slot.
	move: async ({ request, params }) => {
		const move = parseMoveForm(await request.formData());
		if (move) projects.moveTool(params.id, move.key, move.by);
	},
	// Arrange mode's hill chart buttons: above the tools, below them, or hidden.
	placeHill: async ({ request, params }) => {
		const placement = parseHillPlacement((await request.formData()).get('placement'));
		if (!placement) return fail(400, { placeHill: { error: 'Pick top, bottom or hidden.' } });
		if (!projects.setHillPlacement(params.id, placement)) error(404, 'Project not found');
	},
	...hillActions
};
