import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';

// Every tool (to-dos, message board, chat, docs…) hangs off a project.
export const project = sqliteTable('project', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text('name').notNull(),
	description: text('description'),
	pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
	// When the work runs, as YYYY-MM-DD; drives the Lineup. Both optional, and
	// endsOn (inclusive) needs startsOn. A start with no end means "ongoing".
	startsOn: text('starts_on'),
	endsOn: text('ends_on'),
	// Where the hill chart sits on the project page: 'top', 'bottom' or 'hidden'.
	hillPlacement: text('hill_placement').notNull().default('top'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

// Which tools are switched on for a project, and the order they show in.
// Keys come from src/lib/tools.ts. A null position (rows saved before tools
// could be reordered) falls back to the catalog order.
export const projectTool = sqliteTable(
	'project_tool',
	{
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		tool: text('tool').notNull(),
		enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
		position: integer('position')
	},
	(t) => [primaryKey({ columns: [t.projectId, t.tool] })]
);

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

// Card Table: a project's kanban board. Columns hold cards; Triage, Not now and
// Done are built in (see src/lib/cards.ts), the rest are the person's own.
export const cardColumn = sqliteTable(
	'card_column',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		// 'triage' | 'not_now' | 'done' | 'custom'
		kind: text('kind').notNull().default('custom'),
		position: integer('position').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('card_column_project_idx').on(t.projectId)]
);

export const card = sqliteTable(
	'card',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		columnId: text('column_id')
			.notNull()
			.references(() => cardColumn.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		// The card's body: for a user story, the "As a…, I want…, so that…" text.
		notes: text('notes'),
		// Calendar date as YYYY-MM-DD, like todo.due_on.
		dueOn: text('due_on'),
		// Story map fields, all optional: a short id like "HU-01", a one-line status
		// note, a side note, and acceptance criteria stored one per line (shown as AC-1, AC-2…).
		storyId: text('story_id'),
		status: text('status'),
		sideNote: text('side_note'),
		criteria: text('criteria'),
		// The card this one is part of (e.g. a ticket of a spec). Deleting the parent leaves it without one.
		parentId: text('parent_id').references((): AnySQLiteColumn => card.id, {
			onDelete: 'set null'
		}),
		position: integer('position').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('card_column_idx').on(t.columnId)]
);

// A card's comments, oldest first, like message comments.
export const cardComment = sqliteTable(
	'card_comment',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		cardId: text('card_id')
			.notNull()
			.references(() => card.id, { onDelete: 'cascade' }),
		// Markdown source.
		body: text('body').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
	},
	(t) => [index('card_comment_card_idx').on(t.cardId)]
);

// "card_id is blocked by blocker_id". Both cards are in the same project.
export const cardBlocker = sqliteTable(
	'card_blocker',
	{
		cardId: text('card_id')
			.notNull()
			.references(() => card.id, { onDelete: 'cascade' }),
		blockerId: text('blocker_id')
			.notNull()
			.references(() => card.id, { onDelete: 'cascade' })
	},
	(t) => [
		primaryKey({ columns: [t.cardId, t.blockerId] }),
		index('card_blocker_blocker_idx').on(t.blockerId)
	]
);

// Free-form labels, stored lowercase; a card has each one once.
export const cardLabels = sqliteTable(
	'card_label',
	{
		cardId: text('card_id')
			.notNull()
			.references(() => card.id, { onDelete: 'cascade' }),
		name: text('name').notNull()
	},
	(t) => [primaryKey({ columns: [t.cardId, t.name] })]
);

export type CardColumn = typeof cardColumn.$inferSelect;
export type Card = typeof card.$inferSelect;
export type CardComment = typeof cardComment.$inferSelect;

// Message Board: a project has categories and messages, a message has comments.
export const messageCategory = sqliteTable(
	'message_category',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		position: integer('position').notNull().default(0)
	},
	(t) => [index('message_category_project_idx').on(t.projectId)]
);

export const message = sqliteTable(
	'message',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		// Deleting a category keeps its messages, uncategorized.
		categoryId: text('category_id').references(() => messageCategory.id, {
			onDelete: 'set null'
		}),
		title: text('title').notNull(),
		// Markdown source.
		body: text('body').notNull().default(''),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
	},
	(t) => [index('message_project_idx').on(t.projectId, t.createdAt)]
);

export const messageComment = sqliteTable(
	'message_comment',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		messageId: text('message_id')
			.notNull()
			.references(() => message.id, { onDelete: 'cascade' }),
		// Markdown source.
		body: text('body').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
	},
	(t) => [index('message_comment_message_idx').on(t.messageId)]
);

export type MessageCategory = typeof messageCategory.$inferSelect;
export type Message = typeof message.$inferSelect;
export type MessageComment = typeof messageComment.$inferSelect;

// Hill charts: where a to-do list sits on the hill, and every move it made.
// Position runs 0–100: the left half is "figuring it out", the right half "making it happen".
export const hillPosition = sqliteTable('hill_position', {
	listId: text('list_id')
		.primaryKey()
		.references(() => todoList.id, { onDelete: 'cascade' }),
	position: integer('position').notNull().default(0),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const hillMove = sqliteTable(
	'hill_move',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		listId: text('list_id')
			.notNull()
			.references(() => todoList.id, { onDelete: 'cascade' }),
		// null `from` means the list was put on the hill; null `to` means it was taken off.
		from: integer('from_position'),
		to: integer('to_position'),
		movedAt: integer('moved_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('hill_move_list_idx').on(t.listId, t.movedAt)]
);

export type HillMove = typeof hillMove.$inferSelect;

// Schedule: dated events and milestones on a project's calendar.
export const scheduleEntry = sqliteTable(
	'schedule_entry',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		// 'event' or 'milestone'. A milestone is a single all-day marker.
		kind: text('kind', { enum: ['event', 'milestone'] })
			.notNull()
			.default('event'),
		title: text('title').notNull(),
		notes: text('notes'),
		// Calendar dates as YYYY-MM-DD; endsOn is inclusive and null for one-day entries.
		startsOn: text('starts_on').notNull(),
		endsOn: text('ends_on'),
		// Local wall-clock times as HH:MM; both null means all day.
		startTime: text('start_time'),
		endTime: text('end_time'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('schedule_entry_project_idx').on(t.projectId, t.startsOn)]
);

export type ScheduleEntry = typeof scheduleEntry.$inferSelect;

// Automatic Check-ins: a question asked on a schedule, and one answer per day it was asked.
export const checkinQuestion = sqliteTable(
	'checkin_question',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		prompt: text('prompt').notNull(),
		// See CADENCES in src/lib/checkins.ts.
		cadence: text('cadence', { enum: ['daily', 'weekdays', 'weekly', 'biweekly'] })
			.notNull()
			.default('weekdays'),
		// 0 = Sunday … 6 = Saturday, for weekly and biweekly.
		weekday: integer('weekday').notNull().default(1),
		// YYYY-MM-DD: first day it can be asked; biweekly counts from here.
		startsOn: text('starts_on').notNull(),
		paused: integer('paused', { mode: 'boolean' }).notNull().default(false),
		position: integer('position').notNull().default(0),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('checkin_question_project_idx').on(t.projectId)]
);

export const checkinAnswer = sqliteTable(
	'checkin_answer',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		questionId: text('question_id')
			.notNull()
			.references(() => checkinQuestion.id, { onDelete: 'cascade' }),
		// YYYY-MM-DD: the day the question was asked, which this answers.
		askedOn: text('asked_on').notNull(),
		// Markdown source.
		body: text('body').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
	},
	(t) => [uniqueIndex('checkin_answer_question_day_idx').on(t.questionId, t.askedOn)]
);

export type CheckinQuestion = typeof checkinQuestion.$inferSelect;
export type CheckinAnswer = typeof checkinAnswer.$inferSelect;

// Docs & Files: a project's folders, and the docs, uploaded files and external links in them.
// A null folderId means the item sits at the top level. Deleting a folder deletes what's inside.
export const docsFolder = sqliteTable(
	'docs_folder',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		parentId: text('parent_id').references((): AnySQLiteColumn => docsFolder.id, {
			onDelete: 'cascade'
		}),
		name: text('name').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [index('docs_folder_project_idx').on(t.projectId, t.parentId)]
);

export const docsItem = sqliteTable(
	'docs_item',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		folderId: text('folder_id').references(() => docsFolder.id, { onDelete: 'cascade' }),
		kind: text('kind', { enum: ['doc', 'file', 'link'] }).notNull(),
		title: text('title').notNull(),
		// doc: Markdown source. file and link: an optional note.
		body: text('body').notNull().default(''),
		// link: the external URL.
		url: text('url'),
		// file: the original name, its type and size. The bytes live on disk under
		// UPLOADS_DIR/<projectId>/<id>, never in the database.
		fileName: text('file_name'),
		mimeType: text('mime_type'),
		size: integer('size'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
	},
	(t) => [index('docs_item_project_idx').on(t.projectId, t.folderId)]
);

export type DocsFolder = typeof docsFolder.$inferSelect;
export type DocsItem = typeof docsItem.$inferSelect;

// --- Hey! (notifications inbox) ---------------------------------------------
// The inbox itself is built on the fly from to-dos, the schedule, comments and
// other tools (see src/lib/server/hey.ts). Only what the person has seen and
// their focus settings are stored.

/** Notifications the person has read, keyed by the item's stable key (e.g. `comment:<id>`). */
export const heyRead = sqliteTable('hey_read', {
	key: text('key').primaryKey(),
	readAt: integer('read_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

/** One row (id 1): quiet hours and a manual pause that hold back the Hey! badge. */
export const heySettings = sqliteTable('hey_settings', {
	id: integer('id').primaryKey(),
	quietEnabled: integer('quiet_enabled', { mode: 'boolean' }).notNull().default(false),
	// Local wall-clock times as HH:MM. A start after the end wraps past midnight.
	quietStart: text('quiet_start').notNull().default('18:00'),
	quietEnd: text('quiet_end').notNull().default('08:00'),
	quietWeekends: integer('quiet_weekends', { mode: 'boolean' }).notNull().default(false),
	pausedUntil: integer('paused_until', { mode: 'timestamp' })
});

export type HeySettings = typeof heySettings.$inferSelect;

// --- Version history -------------------------------------------------------
// A copy of a linked GitHub repository's merged pull requests, default-branch
// commits and releases, synced on demand (src/lib/server/history.ts). The page
// turns them into plain-language entries with src/lib/history.ts.

/** The GitHub repository a project's history comes from, and how its last sync went. */
export const historySource = sqliteTable('history_source', {
	projectId: text('project_id')
		.primaryKey()
		.references(() => project.id, { onDelete: 'cascade' }),
	// owner/name as typed or pasted, normalized.
	repo: text('repo').notNull(),
	// Filled by the first sync.
	defaultBranch: text('default_branch'),
	syncedAt: integer('synced_at', { mode: 'timestamp' }),
	// The last sync's error for the person, or null when it worked.
	error: text('error')
});

export const historyPull = sqliteTable(
	'history_pull',
	{
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		number: integer('number').notNull(),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		author: text('author'),
		url: text('url').notNull(),
		// ISO 8601, as GitHub sends it.
		mergedAt: text('merged_at').notNull(),
		mergeSha: text('merge_sha')
	},
	(t) => [primaryKey({ columns: [t.projectId, t.number] })]
);

export const historyCommit = sqliteTable(
	'history_commit',
	{
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		sha: text('sha').notNull(),
		// Parent shas, space-separated: the first one is the branch's previous commit.
		parents: text('parents').notNull().default(''),
		message: text('message').notNull(),
		author: text('author'),
		url: text('url').notNull(),
		committedAt: text('committed_at').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.projectId, t.sha] }),
		index('history_commit_date_idx').on(t.projectId, t.committedAt)
	]
);

export const historyRelease = sqliteTable(
	'history_release',
	{
		projectId: text('project_id')
			.notNull()
			.references(() => project.id, { onDelete: 'cascade' }),
		tag: text('tag').notNull(),
		name: text('name'),
		url: text('url').notNull(),
		publishedAt: text('published_at').notNull()
	},
	(t) => [primaryKey({ columns: [t.projectId, t.tag] })]
);

export type HistorySource = typeof historySource.$inferSelect;
export type HistoryPull = typeof historyPull.$inferSelect;
export type HistoryCommit = typeof historyCommit.$inferSelect;
export type HistoryRelease = typeof historyRelease.$inferSelect;

// --- Online sync ------------------------------------------------------------
// The app always reads and writes this local file. When SYNC_URL is set,
// triggers (installed by src/lib/server/sync/triggers.ts) note every changed
// row here, and a background job copies them to the online database and pulls
// in changes from other computers (src/lib/server/sync/engine.ts).

/** One row per synced table row: its latest version and whether it still needs pushing. */
export const syncRow = sqliteTable(
	'sync_row',
	{
		table: text('tbl').notNull(),
		// The row's primary key as a JSON array, e.g. ["<uuid>"].
		key: text('pk').notNull(),
		// Milliseconds since 1970 of the last change; the newer version wins a conflict.
		version: integer('version').notNull(),
		deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
		// Changed here and not yet pushed.
		dirty: integer('dirty', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [primaryKey({ columns: [t.table, t.key] }), index('sync_row_dirty_idx').on(t.dirty)]
);

/** Sync bookkeeping as key/value pairs: device id, pull cursor, last result. */
export const syncState = sqliteTable('sync_state', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});
