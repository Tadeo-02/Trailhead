import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { addTodoAction, toggleTodoAction } from '#lib/server/todo-actions.ts';
import { deleteList, getListWithTodos, updateList } from '#lib/server/todos.ts';
import { parseListForm } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const list = getListWithTodos(db, params.id, params.listId);
	if (!list) error(404, 'List not found');
	return { list };
};

export const actions: Actions = {
	updateList: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseListForm(form);
		if (!parsed.ok) {
			return fail(400, { updateList: { errors: parsed.errors, values: Object.fromEntries(form) } });
		}
		if (!updateList(db, params.id, params.listId, parsed.data)) error(404, 'List not found');
		return { updateList: { saved: true } };
	},
	deleteList: ({ params }) => {
		if (!deleteList(db, params.id, params.listId)) error(404, 'List not found');
		redirect(303, `/projects/${params.id}/todos`);
	},
	addTodo: addTodoAction,
	toggle: toggleTodoAction
};
