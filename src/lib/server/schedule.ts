import { and, asc, eq, gte, isNotNull, lte, or, sql } from 'drizzle-orm';
import { scheduleEntry, todo, todoList, type ScheduleEntry } from './db/schema';
import type { Db } from './todos';
import type { EntryInput } from '#lib/schedule.ts';

/** A to-do with a due date, as it shows on the calendar. */
export interface DueTodo {
	id: string;
	title: string;
	dueOn: string;
	done: boolean;
	listId: string;
	listName: string;
}

/**
 * Events and milestones in a project that touch the range `from`..`to` (inclusive,
 * YYYY-MM-DD), by start date, all-day entries before timed ones.
 */
export function getEntriesInRange(
	db: Db,
	projectId: string,
	from: string,
	to: string
): ScheduleEntry[] {
	return db
		.select()
		.from(scheduleEntry)
		.where(
			and(
				eq(scheduleEntry.projectId, projectId),
				lte(scheduleEntry.startsOn, to),
				gte(sql`coalesce(${scheduleEntry.endsOn}, ${scheduleEntry.startsOn})`, from)
			)
		)
		.orderBy(
			asc(scheduleEntry.startsOn),
			asc(sql`${scheduleEntry.startTime} is not null`),
			asc(scheduleEntry.startTime),
			asc(scheduleEntry.createdAt)
		)
		.all();
}

/** Upcoming events and milestones: those still running on or after `from`, soonest first. */
export function getUpcomingEntries(
	db: Db,
	projectId: string,
	from: string,
	limit = 10
): ScheduleEntry[] {
	return db
		.select()
		.from(scheduleEntry)
		.where(
			and(
				eq(scheduleEntry.projectId, projectId),
				or(gte(scheduleEntry.startsOn, from), gte(scheduleEntry.endsOn, from))
			)
		)
		.orderBy(
			asc(scheduleEntry.startsOn),
			asc(sql`${scheduleEntry.startTime} is not null`),
			asc(scheduleEntry.startTime)
		)
		.limit(limit)
		.all();
}

/** Every event and milestone in a project, for the iCal feed. */
export function getAllEntries(db: Db, projectId: string): ScheduleEntry[] {
	return db
		.select()
		.from(scheduleEntry)
		.where(eq(scheduleEntry.projectId, projectId))
		.orderBy(asc(scheduleEntry.startsOn))
		.all();
}

/** To-dos in a project due within `from`..`to`, done or not. Leave the range out for all of them. */
export function getDueTodos(
	db: Db,
	projectId: string,
	range?: { from: string; to: string }
): DueTodo[] {
	return db
		.select({
			id: todo.id,
			title: todo.title,
			dueOn: sql<string>`${todo.dueOn}`,
			done: sql<boolean>`${todo.completedAt} is not null`,
			listId: todoList.id,
			listName: todoList.name
		})
		.from(todo)
		.innerJoin(todoList, eq(todo.listId, todoList.id))
		.where(
			and(
				eq(todoList.projectId, projectId),
				isNotNull(todo.dueOn),
				range ? and(gte(todo.dueOn, range.from), lte(todo.dueOn, range.to)) : undefined
			)
		)
		.orderBy(asc(todo.dueOn), asc(todo.position))
		.all()
		.map((row) => ({ ...row, done: Boolean(row.done) }));
}

export function getEntry(db: Db, projectId: string, entryId: string): ScheduleEntry | undefined {
	return db
		.select()
		.from(scheduleEntry)
		.where(and(eq(scheduleEntry.id, entryId), eq(scheduleEntry.projectId, projectId)))
		.get();
}

export function createEntry(db: Db, projectId: string, input: EntryInput): ScheduleEntry {
	return db
		.insert(scheduleEntry)
		.values({ projectId, ...input })
		.returning()
		.get();
}

export function updateEntry(
	db: Db,
	projectId: string,
	entryId: string,
	input: EntryInput,
	now: Date = new Date()
): boolean {
	const result = db
		.update(scheduleEntry)
		.set({ ...input, updatedAt: now })
		.where(and(eq(scheduleEntry.id, entryId), eq(scheduleEntry.projectId, projectId)))
		.run();
	return result.changes > 0;
}

export function deleteEntry(db: Db, projectId: string, entryId: string): boolean {
	const result = db
		.delete(scheduleEntry)
		.where(and(eq(scheduleEntry.id, entryId), eq(scheduleEntry.projectId, projectId)))
		.run();
	return result.changes > 0;
}
