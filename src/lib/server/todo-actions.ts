// Form actions shared by the to-do pages.
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { db } from './db';
import { createTodo, setTodoCompleted } from './todos';
import { parseTodoForm } from '#lib/todos.ts';

type Event = RequestEvent<{ id: string }>;

function field(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value : '';
}

/** Add a to-do to the list named by the form's `listId`. */
export async function addTodoAction({ request, params }: Event) {
	const form = await request.formData();
	const listId = field(form, 'listId');
	const parsed = parseTodoForm(form);
	if (!parsed.ok) {
		return fail(400, {
			addTodo: { listId, errors: parsed.errors, values: Object.fromEntries(form) }
		});
	}
	if (!createTodo(db, params.id, listId, parsed.data)) error(404, 'List not found');
	return { addTodo: { listId, added: true } };
}

/** Check or uncheck the to-do named by the form's `todoId`. */
export async function toggleTodoAction({ request, params }: Event) {
	const form = await request.formData();
	const todoId = field(form, 'todoId');
	const completed = form.get('completed') === 'true';
	if (!setTodoCompleted(db, params.id, todoId, completed)) error(404, 'To-do not found');
	return { toggled: todoId };
}
