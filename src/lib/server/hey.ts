// Hey!: one inbox for everything that wants the person's attention.
//
// Nothing is stored per notification. Each provider below looks at its tool's
// own tables and returns what's relevant right now; this module adds read state
// and the focus/quiet-hours settings. To feed a new tool into Hey! (Check-ins,
// Chat…), write a provider and add it to `heyProviders`.
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import {
	heyRead,
	heySettings,
	message,
	messageComment,
	project,
	projectTool,
	scheduleEntry,
	todo,
	todoList
} from './db/schema';
import type { Db } from './todos';
import { getDueCheckins } from './checkins';
import { DEFAULT_QUIET, excerpt, pausedUntil, type HeyItem, type QuietSettings } from '#lib/hey.ts';
import { addDays, formatDue, localIsoDate } from '#lib/todos.ts';
import { formatTime } from '#lib/schedule.ts';
import type { ToolKey } from '#lib/tools.ts';

export interface HeyContext {
	now: Date;
	/** Today as YYYY-MM-DD in local time. */
	today: string;
	/** False when the project has switched the tool off. */
	toolOn: (projectId: string, tool: ToolKey) => boolean;
}

export type HeyProvider = (db: Db, ctx: HeyContext) => HeyItem[];

/** How far back new comments show up. */
export const COMMENT_DAYS = 14;
/** Read marks older than this are dropped; the items they covered are long gone. */
const READ_KEEP_DAYS = 90;

function localDate(isoDate: string, time?: string | null): Date {
	const [y, m, d] = isoDate.split('-').map(Number);
	const [hh, mm] = (time ?? '00:00').split(':').map(Number);
	return new Date(y, m - 1, d, hh, mm);
}

/** Open to-dos that are overdue or due today. */
export const todoProvider: HeyProvider = (db, { today, toolOn }) =>
	db
		.select({
			id: todo.id,
			title: todo.title,
			dueOn: sql<string>`${todo.dueOn}`,
			listName: todoList.name,
			projectId: project.id,
			projectName: project.name
		})
		.from(todo)
		.innerJoin(todoList, eq(todo.listId, todoList.id))
		.innerJoin(project, eq(todoList.projectId, project.id))
		.where(and(isNull(todo.completedAt), isNotNull(todo.dueOn), lte(todo.dueOn, today)))
		.all()
		.filter((row) => toolOn(row.projectId, 'todos'))
		.map((row) => {
			const overdue = row.dueOn < today;
			return {
				// The due date is part of the key, so moving the date brings it back as new.
				key: `todo:${row.id}:${row.dueOn}`,
				kind: overdue ? 'overdue' : 'due',
				title: row.title,
				detail: `${row.listName} · ${overdue ? `Overdue since ${formatDue(row.dueOn, today)}` : 'Due today'}`,
				projectId: row.projectId,
				projectName: row.projectName,
				at: localDate(row.dueOn),
				target: { type: 'todo', projectId: row.projectId, todoId: row.id }
			} satisfies HeyItem;
		});

/** Schedule events and milestones happening today. */
export const scheduleProvider: HeyProvider = (db, { today, toolOn }) =>
	db
		.select({ entry: scheduleEntry, projectName: project.name })
		.from(scheduleEntry)
		.innerJoin(project, eq(scheduleEntry.projectId, project.id))
		.where(
			and(
				lte(scheduleEntry.startsOn, today),
				or(
					gte(scheduleEntry.endsOn, today),
					and(isNull(scheduleEntry.endsOn), eq(scheduleEntry.startsOn, today))
				)
			)
		)
		.all()
		.filter(({ entry }) => toolOn(entry.projectId, 'schedule'))
		.map(({ entry, projectName }) => {
			const when =
				entry.startTime && entry.endTime
					? `${formatTime(entry.startTime)} – ${formatTime(entry.endTime)}`
					: entry.startTime
						? formatTime(entry.startTime)
						: 'All day';
			const through =
				entry.endsOn && entry.endsOn !== entry.startsOn
					? ` · Through ${formatDue(entry.endsOn, today)}`
					: '';
			return {
				// One notification per entry, even when it spans several days.
				key: `entry:${entry.id}:${entry.startsOn}`,
				kind: entry.kind === 'milestone' ? 'milestone' : 'event',
				title: entry.title,
				detail: entry.kind === 'milestone' ? 'Milestone today' : `Today · ${when}${through}`,
				projectId: entry.projectId,
				projectName,
				at: localDate(today, entry.startTime),
				target: { type: 'entry', projectId: entry.projectId, entryId: entry.id }
			} satisfies HeyItem;
		});

/** Comments on Message Board posts from the last couple of weeks. */
export const commentProvider: HeyProvider = (db, { now, toolOn }) => {
	const since = new Date(now.getTime() - COMMENT_DAYS * 24 * 60 * 60 * 1000);
	return db
		.select({
			id: messageComment.id,
			body: messageComment.body,
			createdAt: messageComment.createdAt,
			messageId: message.id,
			messageTitle: message.title,
			projectId: project.id,
			projectName: project.name
		})
		.from(messageComment)
		.innerJoin(message, eq(messageComment.messageId, message.id))
		.innerJoin(project, eq(message.projectId, project.id))
		.where(gte(messageComment.createdAt, since))
		.orderBy(desc(messageComment.createdAt))
		.all()
		.filter((row) => toolOn(row.projectId, 'messages'))
		.map(
			(row) =>
				({
					key: `comment:${row.id}`,
					kind: 'comment',
					title: `New comment on “${row.messageTitle}”`,
					detail: excerpt(row.body),
					projectId: row.projectId,
					projectName: row.projectName,
					at: row.createdAt,
					target: {
						type: 'message',
						projectId: row.projectId,
						messageId: row.messageId,
						commentId: row.id
					}
				}) satisfies HeyItem
		);
};

/** Check-in questions still waiting for an answer. Each round (question + day) is new. */
export const checkinProvider: HeyProvider = (db, { today }) =>
	// getDueCheckins already skips projects with Check-ins switched off.
	getDueCheckins(db, today).map(
		(c) =>
			({
				key: `checkin:${c.questionId}:${c.dueOn}`,
				kind: 'checkin',
				title: c.prompt,
				detail: c.dueOn === today ? 'Asked today' : `Waiting since ${formatDue(c.dueOn, today)}`,
				projectId: c.projectId,
				projectName: c.projectName,
				at: localDate(c.dueOn, '09:00'),
				target: { type: 'checkin', projectId: c.projectId, questionId: c.questionId }
			}) satisfies HeyItem
	);

/**
 * Everything that feeds Hey!. A new tool adds a provider here, plus a target
 * type in HeyTarget (src/lib/hey.ts) and its route in hey-href.ts.
 */
export const heyProviders: HeyProvider[] = [
	todoProvider,
	scheduleProvider,
	commentProvider,
	checkinProvider
];

function toolChecker(db: Db): HeyContext['toolOn'] {
	// A missing row means the tool is on (see project-store.ts).
	const off = new Set(
		db
			.select({ projectId: projectTool.projectId, tool: projectTool.tool })
			.from(projectTool)
			.where(eq(projectTool.enabled, false))
			.all()
			.map((r) => `${r.projectId}:${r.tool}`)
	);
	return (projectId, tool) => !off.has(`${projectId}:${tool}`);
}

/** Every current notification, newest first. */
export function getFeed(
	db: Db,
	now = new Date(),
	providers: HeyProvider[] = heyProviders
): HeyItem[] {
	const ctx: HeyContext = { now, today: localIsoDate(now), toolOn: toolChecker(db) };
	return providers.flatMap((p) => p(db, ctx)).sort((a, b) => b.at.getTime() - a.at.getTime());
}

export interface HeyEntry extends HeyItem {
	read: boolean;
}

export interface HeyState {
	items: HeyEntry[];
	unread: number;
	/** When alerts come back on, or null if they aren't paused. */
	pausedUntil: Date | null;
	settings: QuietSettings;
}

export function getHey(db: Db, now = new Date(), providers?: HeyProvider[]): HeyState {
	const feed = getFeed(db, now, providers);
	const read = new Set(
		feed.length
			? db
					.select({ key: heyRead.key })
					.from(heyRead)
					.where(
						inArray(
							heyRead.key,
							feed.map((i) => i.key)
						)
					)
					.all()
					.map((r) => r.key)
			: []
	);
	const items = feed.map((item) => ({ ...item, read: read.has(item.key) }));
	const settings = getSettings(db);
	return {
		items,
		unread: items.filter((i) => !i.read).length,
		pausedUntil: pausedUntil(settings, now),
		settings
	};
}

export function markRead(db: Db, keys: string[], now = new Date()): void {
	if (keys.length === 0) return;
	db.transaction((tx) => {
		tx.insert(heyRead)
			.values(keys.map((key) => ({ key, readAt: now })))
			.onConflictDoNothing()
			.run();
		const cutoff = localDate(addDays(localIsoDate(now), -READ_KEEP_DAYS));
		tx.delete(heyRead).where(lt(heyRead.readAt, cutoff)).run();
	});
}

export function markUnread(db: Db, key: string): void {
	db.delete(heyRead).where(eq(heyRead.key, key)).run();
}

/** Mark everything currently in the inbox as read. */
export function markAllRead(db: Db, now = new Date(), providers?: HeyProvider[]): void {
	markRead(
		db,
		getFeed(db, now, providers).map((i) => i.key),
		now
	);
}

/** Seeing a message counts as reading its comments. */
export function markMessageRead(db: Db, messageId: string, now = new Date()): void {
	const ids = db
		.select({ id: messageComment.id })
		.from(messageComment)
		.where(eq(messageComment.messageId, messageId))
		.all();
	markRead(
		db,
		ids.map((c) => `comment:${c.id}`),
		now
	);
}

export function getSettings(db: Db): QuietSettings {
	const row = db.select().from(heySettings).where(eq(heySettings.id, 1)).get();
	if (!row) return { ...DEFAULT_QUIET };
	return {
		quietEnabled: row.quietEnabled,
		quietStart: row.quietStart,
		quietEnd: row.quietEnd,
		quietWeekends: row.quietWeekends,
		pausedUntil: row.pausedUntil
	};
}

export function saveSettings(db: Db, patch: Partial<QuietSettings>): QuietSettings {
	const next = { ...getSettings(db), ...patch };
	db.insert(heySettings)
		.values({ id: 1, ...next })
		.onConflictDoUpdate({ target: heySettings.id, set: next })
		.run();
	return next;
}
