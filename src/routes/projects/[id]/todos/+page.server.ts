import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { addTodoAction, toggleTodoAction } from '#lib/server/todo-actions.ts';
import { createList, getListsWithTodos } from '#lib/server/todos.ts';
import { parseListForm } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	return { lists: getListsWithTodos(db, params.id) };
};

export const actions: Actions = {
	createList: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseListForm(form);
		if (!parsed.ok) {
			return fail(400, { createList: { errors: parsed.errors, values: Object.fromEntries(form) } });
		}
		const list = createList(db, params.id, parsed.data);
		redirect(303, `/projects/${params.id}/todos#list-${list.id}`);
	},
	addTodo: addTodoAction,
	toggle: toggleTodoAction
};
