import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { hillMove, hillPosition, todo, todoList } from './db/schema';
import type { Db } from './todos';
import { clampPosition, type Hill } from '#lib/hill.ts';

export type { Hill, HillList } from '#lib/hill.ts';

/** Moves of the same list closer together than this are merged into one history entry. */
export const MERGE_WINDOW_MS = 2 * 60 * 1000;

export interface HillHistoryEntry {
	id: string;
	listId: string;
	listName: string;
	from: number | null;
	to: number | null;
	movedAt: Date;
}

function listInProject(db: Db, projectId: string, listId: string): boolean {
	return !!db
		.select({ id: todoList.id })
		.from(todoList)
		.where(and(eq(todoList.id, listId), eq(todoList.projectId, projectId)))
		.get();
}

/** The project's hill: which lists are on it, where, and which could be added. */
export function getHill(db: Db, projectId: string): Hill {
	const rows = db
		.select({ list: todoList, hill: hillPosition })
		.from(todoList)
		.leftJoin(hillPosition, eq(hillPosition.listId, todoList.id))
		.where(eq(todoList.projectId, projectId))
		.orderBy(asc(todoList.position), asc(todoList.createdAt))
		.all();

	const onHill = rows.filter((r) => r.hill);
	const counts = new Map<string, { done: number; total: number }>();
	if (onHill.length) {
		const items = db
			.select({ listId: todo.listId, completedAt: todo.completedAt })
			.from(todo)
			.where(
				inArray(
					todo.listId,
					onHill.map((r) => r.list.id)
				)
			)
			.all();
		for (const item of items) {
			const c = counts.get(item.listId) ?? { done: 0, total: 0 };
			c.total++;
			if (item.completedAt) c.done++;
			counts.set(item.listId, c);
		}
	}

	return {
		lists: onHill.map(({ list, hill }) => ({
			listId: list.id,
			name: list.name,
			position: hill!.position,
			updatedAt: hill!.updatedAt,
			...(counts.get(list.id) ?? { done: 0, total: 0 })
		})),
		available: rows.filter((r) => !r.hill).map((r) => ({ id: r.list.id, name: r.list.name }))
	};
}

/** Put a list on the hill. Returns false if the list isn't in the project or is already there. */
export function addToHill(
	db: Db,
	projectId: string,
	listId: string,
	position = 0,
	now: Date = new Date()
): boolean {
	if (!listInProject(db, projectId, listId)) return false;
	const to = clampPosition(position);
	return db.transaction((tx) => {
		const inserted = tx
			.insert(hillPosition)
			.values({ listId, position: to, updatedAt: now })
			.onConflictDoNothing()
			.run();
		if (inserted.changes === 0) return false;
		tx.insert(hillMove).values({ listId, from: null, to, movedAt: now }).run();
		return true;
	});
}

/**
 * Move a list along the hill and record it in the history. A move soon after the
 * previous one (a drag, then a nudge) is merged into it, so the history shows
 * deliberate moves rather than every step. Returns false if the list isn't on the hill.
 */
export function moveOnHill(
	db: Db,
	projectId: string,
	listId: string,
	position: number,
	now: Date = new Date()
): boolean {
	if (!listInProject(db, projectId, listId)) return false;
	const to = clampPosition(position);
	return db.transaction((tx) => {
		const current = tx.select().from(hillPosition).where(eq(hillPosition.listId, listId)).get();
		if (!current) return false;
		if (current.position === to) return true;

		tx.update(hillPosition)
			.set({ position: to, updatedAt: now })
			.where(eq(hillPosition.listId, listId))
			.run();

		const last = tx
			.select()
			.from(hillMove)
			.where(eq(hillMove.listId, listId))
			.orderBy(desc(hillMove.movedAt))
			.limit(1)
			.get();
		const mergeable =
			last &&
			last.from !== null &&
			last.to === current.position &&
			now.getTime() - last.movedAt.getTime() < MERGE_WINDOW_MS;

		if (!mergeable) {
			tx.insert(hillMove).values({ listId, from: current.position, to, movedAt: now }).run();
		} else if (last.from === to) {
			// Moved back to where it started: the merged move cancels out.
			tx.delete(hillMove).where(eq(hillMove.id, last.id)).run();
		} else {
			tx.update(hillMove).set({ to, movedAt: now }).where(eq(hillMove.id, last.id)).run();
		}
		return true;
	});
}

/** Take a list off the hill, keeping its history. Returns false if it wasn't on it. */
export function removeFromHill(
	db: Db,
	projectId: string,
	listId: string,
	now: Date = new Date()
): boolean {
	if (!listInProject(db, projectId, listId)) return false;
	return db.transaction((tx) => {
		const current = tx.select().from(hillPosition).where(eq(hillPosition.listId, listId)).get();
		if (!current) return false;
		tx.delete(hillPosition).where(eq(hillPosition.listId, listId)).run();
		tx.insert(hillMove).values({ listId, from: current.position, to: null, movedAt: now }).run();
		return true;
	});
}

/** The project's hill moves, newest first. */
export function getHillHistory(db: Db, projectId: string, limit = 100): HillHistoryEntry[] {
	return db
		.select({
			id: hillMove.id,
			listId: hillMove.listId,
			listName: todoList.name,
			from: hillMove.from,
			to: hillMove.to,
			movedAt: hillMove.movedAt
		})
		.from(hillMove)
		.innerJoin(todoList, eq(hillMove.listId, todoList.id))
		.where(eq(todoList.projectId, projectId))
		.orderBy(desc(hillMove.movedAt))
		.limit(limit)
		.all();
}
