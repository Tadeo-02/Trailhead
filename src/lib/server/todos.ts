import { and, asc, desc, eq, isNotNull, isNull, lte, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './db/schema';
import { project, todo, todoList, type Todo, type TodoList } from './db/schema';
import type { ListInput, TodoInput } from '#lib/todos.ts';

export type Db = BetterSQLite3Database<typeof schema>;

export interface ListWithTodos extends TodoList {
	open: Todo[];
	completed: Todo[];
}

/** Every list in a project, each with its open and completed to-dos. */
export function getListsWithTodos(db: Db, projectId: string): ListWithTodos[] {
	const lists = db
		.select()
		.from(todoList)
		.where(eq(todoList.projectId, projectId))
		.orderBy(asc(todoList.position), asc(todoList.createdAt))
		.all();
	if (lists.length === 0) return [];

	const items = db
		.select({ todo })
		.from(todo)
		.innerJoin(todoList, eq(todo.listId, todoList.id))
		.where(eq(todoList.projectId, projectId))
		.orderBy(asc(todo.position), asc(todo.createdAt))
		.all()
		.map((row) => row.todo);

	return lists.map((list) => {
		const mine = items.filter((item) => item.listId === list.id);
		return {
			...list,
			open: mine.filter((item) => !item.completedAt),
			completed: mine
				.filter((item) => item.completedAt)
				.sort((a, b) => b.completedAt!.getTime() - a.completedAt!.getTime())
		};
	});
}

/** One list with its to-dos, only if it belongs to the project. */
export function getListWithTodos(
	db: Db,
	projectId: string,
	listId: string
): ListWithTodos | undefined {
	return getListsWithTodos(db, projectId).find((list) => list.id === listId);
}

export function createList(db: Db, projectId: string, input: ListInput): TodoList {
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(todoList.position)}, -1) + 1` })
		.from(todoList)
		.where(eq(todoList.projectId, projectId))
		.all();
	return db
		.insert(todoList)
		.values({ projectId, name: input.name, description: input.description, position: next })
		.returning()
		.get();
}

export function updateList(db: Db, projectId: string, listId: string, input: ListInput): boolean {
	const result = db
		.update(todoList)
		.set({ name: input.name, description: input.description })
		.where(and(eq(todoList.id, listId), eq(todoList.projectId, projectId)))
		.run();
	return result.changes > 0;
}

export function deleteList(db: Db, projectId: string, listId: string): boolean {
	const result = db
		.delete(todoList)
		.where(and(eq(todoList.id, listId), eq(todoList.projectId, projectId)))
		.run();
	return result.changes > 0;
}

function listInProject(db: Db, projectId: string, listId: string): boolean {
	return !!db
		.select({ id: todoList.id })
		.from(todoList)
		.where(and(eq(todoList.id, listId), eq(todoList.projectId, projectId)))
		.get();
}

/** Add a to-do at the bottom of a list. Returns undefined if the list is not in the project. */
export function createTodo(
	db: Db,
	projectId: string,
	listId: string,
	input: TodoInput
): Todo | undefined {
	if (!listInProject(db, projectId, listId)) return undefined;
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(todo.position)}, -1) + 1` })
		.from(todo)
		.where(eq(todo.listId, listId))
		.all();
	return db
		.insert(todo)
		.values({ listId, ...input, position: next })
		.returning()
		.get();
}

export interface TodoWithList {
	todo: Todo;
	list: TodoList;
}

/** One to-do and its list, only if it belongs to the project. */
export function getTodo(db: Db, projectId: string, todoId: string): TodoWithList | undefined {
	return db
		.select({ todo, list: todoList })
		.from(todo)
		.innerJoin(todoList, eq(todo.listId, todoList.id))
		.where(and(eq(todo.id, todoId), eq(todoList.projectId, projectId)))
		.get();
}

export function updateTodo(db: Db, projectId: string, todoId: string, input: TodoInput): boolean {
	if (!getTodo(db, projectId, todoId)) return false;
	db.update(todo).set(input).where(eq(todo.id, todoId)).run();
	return true;
}

/** Mark a to-do done or not done. */
export function setTodoCompleted(
	db: Db,
	projectId: string,
	todoId: string,
	completed: boolean,
	now: Date = new Date()
): boolean {
	if (!getTodo(db, projectId, todoId)) return false;
	db.update(todo)
		.set({ completedAt: completed ? now : null })
		.where(eq(todo.id, todoId))
		.run();
	return true;
}

export function deleteTodo(db: Db, projectId: string, todoId: string): boolean {
	if (!getTodo(db, projectId, todoId)) return false;
	db.delete(todo).where(eq(todo.id, todoId)).run();
	return true;
}

export interface UpcomingTodo {
	id: string;
	title: string;
	dueOn: string;
	listId: string;
	listName: string;
	projectId: string;
	projectName: string;
}

/**
 * Open to-dos with a due date on or before `until` (YYYY-MM-DD), across every project,
 * soonest first. Overdue items are included.
 */
export function getUpcomingTodos(
	db: Db,
	{ until, limit = 20 }: { until: string; limit?: number }
): UpcomingTodo[] {
	return db
		.select({
			id: todo.id,
			title: todo.title,
			dueOn: sql<string>`${todo.dueOn}`,
			listId: todoList.id,
			listName: todoList.name,
			projectId: project.id,
			projectName: project.name
		})
		.from(todo)
		.innerJoin(todoList, eq(todo.listId, todoList.id))
		.innerJoin(project, eq(todoList.projectId, project.id))
		.where(and(isNull(todo.completedAt), isNotNull(todo.dueOn), lte(todo.dueOn, until)))
		.orderBy(asc(todo.dueOn), desc(project.pinned), asc(todo.position))
		.limit(limit)
		.all();
}
