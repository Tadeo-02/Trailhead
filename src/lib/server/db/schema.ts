import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Starting point: every tool (to-dos, message board, chat, docs…) hangs off a project.
export const project = sqliteTable('project', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text('name').notNull(),
	description: text('description'),
	pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

// To-dos: a project has many lists, a list has many to-dos.
export const todoList = sqliteTable(
	'todo_list',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		position: integer('position').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('todo_list_project_idx').on(t.projectId)]
);

export const todo = sqliteTable(
	'todo',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		listId: text('list_id')
			.notNull()
			.references(() => todoList.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		notes: text('notes'),
		// Calendar date as YYYY-MM-DD, so it sorts and compares as text without time zones.
		dueOn: text('due_on'),
		completedAt: integer('completed_at', { mode: 'timestamp' }),
		position: integer('position').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('todo_list_idx').on(t.listId), index('todo_due_idx').on(t.dueOn)]
);

export type TodoList = typeof todoList.$inferSelect;
export type Todo = typeof todo.$inferSelect;
