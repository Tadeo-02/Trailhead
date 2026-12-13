import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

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
