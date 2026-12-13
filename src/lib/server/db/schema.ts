import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Every tool (to-dos, message board, chat, docs…) hangs off a project.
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

// Which tools are switched on for a project. Keys come from src/lib/tools.ts.
export const projectTool = sqliteTable(
	'project_tool',
	{
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		tool: text('tool').notNull(),
		enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [primaryKey({ columns: [t.projectId, t.tool] })]
);
