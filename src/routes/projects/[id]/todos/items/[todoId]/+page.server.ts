import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { toggleTodoAction } from '#lib/server/todo-actions.ts';
import { deleteTodo, getTodo, updateTodo } from '#lib/server/todos.ts';
import { parseTodoForm } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const found = getTodo(db, params.id, params.todoId);
	if (!found) error(404, 'To-do not found');
	return found;
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseTodoForm(form);
		if (!parsed.ok) {
			return fail(400, { update: { errors: parsed.errors, values: Object.fromEntries(form) } });
		}
		if (!updateTodo(db, params.id, params.todoId, parsed.data)) error(404, 'To-do not found');
		return { update: { saved: true } };
	},
	delete: ({ params }) => {
		const found = getTodo(db, params.id, params.todoId);
		if (!found || !deleteTodo(db, params.id, params.todoId)) error(404, 'To-do not found');
		redirect(303, `/projects/${params.id}/todos/${found.list.id}`);
	},
	toggle: toggleTodoAction
};
