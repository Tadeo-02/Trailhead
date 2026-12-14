import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './db/schema';
import { card, cardColumn, type Card, type CardColumn } from './db/schema';
import {
	BUILT_IN_COLUMNS,
	moveId,
	sortColumns,
	type CardInput,
	type ColumnInput
} from '#lib/cards.ts';

export type Db = BetterSQLite3Database<typeof schema>;

export interface ColumnWithCards extends CardColumn {
	cards: Card[];
}

function columnsOf(db: Db, projectId: string): CardColumn[] {
	return sortColumns(db.select().from(cardColumn).where(eq(cardColumn.projectId, projectId)).all());
}

/** Give a project its built-in Triage, Done and Not now columns if it has none yet. */
export function ensureBoard(db: Db, projectId: string): void {
	const existing = new Set(columnsOf(db, projectId).map((c) => c.kind));
	const missing = BUILT_IN_COLUMNS.filter((c) => !existing.has(c.kind));
	if (missing.length === 0) return;
	db.insert(cardColumn)
		.values(missing.map((c) => ({ projectId, kind: c.kind, name: c.name })))
		.run();
}

/** Every column of a project's board, left to right, each with its cards in order. */
export function getBoard(db: Db, projectId: string): ColumnWithCards[] {
	const columns = columnsOf(db, projectId);
	if (columns.length === 0) return [];
	const cards = db
		.select()
		.from(card)
		.where(
			inArray(
				card.columnId,
				columns.map((c) => c.id)
			)
		)
		.orderBy(asc(card.position), asc(card.createdAt))
		.all();
	return columns.map((column) => ({
		...column,
		cards: cards.filter((c) => c.columnId === column.id)
	}));
}

function getColumn(db: Db, projectId: string, columnId: string): CardColumn | undefined {
	return db
		.select()
		.from(cardColumn)
		.where(and(eq(cardColumn.id, columnId), eq(cardColumn.projectId, projectId)))
		.get();
}

/** Add one of the person's own columns, to the right of the others (before Done). */
export function createColumn(db: Db, projectId: string, input: ColumnInput): CardColumn {
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(cardColumn.position)}, -1) + 1` })
		.from(cardColumn)
		.where(and(eq(cardColumn.projectId, projectId), eq(cardColumn.kind, 'custom')))
		.all();
	return db
		.insert(cardColumn)
		.values({ projectId, name: input.name, kind: 'custom', position: next })
		.returning()
		.get();
}

export function renameColumn(
	db: Db,
	projectId: string,
	columnId: string,
	input: ColumnInput
): boolean {
	const result = db
		.update(cardColumn)
		.set({ name: input.name })
		.where(and(eq(cardColumn.id, columnId), eq(cardColumn.projectId, projectId)))
		.run();
	return result.changes > 0;
}

/** Shift a custom column one place left (-1) or right (1) among the custom columns. */
export function shiftColumn(
	db: Db,
	projectId: string,
	columnId: string,
	direction: -1 | 1
): boolean {
	const from = columnsOf(db, projectId)
		.filter((c) => c.kind === 'custom')
		.findIndex((c) => c.id === columnId);
	if (from === -1) return false;
	return placeColumn(db, projectId, columnId, Math.max(0, from + direction));
}

/**
 * Put a custom column at a 0-based place among the custom columns (past the end means
 * last, just before Done). Built-in columns keep their places, so they can't be moved.
 */
export function placeColumn(db: Db, projectId: string, columnId: string, index: number): boolean {
	const custom = columnsOf(db, projectId).filter((c) => c.kind === 'custom');
	const column = custom.find((c) => c.id === columnId);
	if (!column) return false;
	const order = custom.filter((c) => c !== column);
	order.splice(Math.max(0, Math.min(index, order.length)), 0, column);
	db.transaction((tx) => {
		order.forEach((c, position) =>
			tx.update(cardColumn).set({ position }).where(eq(cardColumn.id, c.id)).run()
		);
	});
	return true;
}

/** Delete a custom column. Its cards go to the bottom of Triage rather than being lost. */
export function deleteColumn(db: Db, projectId: string, columnId: string): boolean {
	const column = getColumn(db, projectId, columnId);
	if (!column || column.kind !== 'custom') return false;
	ensureBoard(db, projectId);
	const triage = columnsOf(db, projectId).find((c) => c.kind === 'triage')!;
	db.transaction((tx) => {
		const [{ next }] = tx
			.select({ next: sql<number>`coalesce(${max(card.position)}, -1) + 1` })
			.from(card)
			.where(eq(card.columnId, triage.id))
			.all();
		const orphans = tx
			.select({ id: card.id })
			.from(card)
			.where(eq(card.columnId, columnId))
			.orderBy(asc(card.position), asc(card.createdAt))
			.all();
		orphans.forEach(({ id }, i) =>
			tx
				.update(card)
				.set({ columnId: triage.id, position: next + i })
				.where(eq(card.id, id))
				.run()
		);
		tx.delete(cardColumn).where(eq(cardColumn.id, columnId)).run();
	});
	return true;
}

/** Add a card at the bottom of a column. Undefined if the column is not in the project. */
export function createCard(
	db: Db,
	projectId: string,
	columnId: string,
	input: CardInput
): Card | undefined {
	if (!getColumn(db, projectId, columnId)) return undefined;
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(card.position)}, -1) + 1` })
		.from(card)
		.where(eq(card.columnId, columnId))
		.all();
	return db
		.insert(card)
		.values({ columnId, ...input, position: next })
		.returning()
		.get();
}

export interface CardWithColumn {
	card: Card;
	column: CardColumn;
}

/** One card and its column, only if it belongs to the project. */
export function getCard(db: Db, projectId: string, cardId: string): CardWithColumn | undefined {
	return db
		.select({ card, column: cardColumn })
		.from(card)
		.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
		.where(and(eq(card.id, cardId), eq(cardColumn.projectId, projectId)))
		.get();
}

export function updateCard(db: Db, projectId: string, cardId: string, input: CardInput): boolean {
	if (!getCard(db, projectId, cardId)) return false;
	db.update(card).set(input).where(eq(card.id, cardId)).run();
	return true;
}

export function deleteCard(db: Db, projectId: string, cardId: string): boolean {
	if (!getCard(db, projectId, cardId)) return false;
	db.delete(card).where(eq(card.id, cardId)).run();
	return true;
}

/**
 * Move a card into a column at a 0-based index (past the end means the bottom).
 * Both the card and the column must belong to the project.
 */
export function moveCard(
	db: Db,
	projectId: string,
	cardId: string,
	toColumnId: string,
	index: number
): boolean {
	const found = getCard(db, projectId, cardId);
	if (!found || !getColumn(db, projectId, toColumnId)) return false;

	const idsIn = (columnId: string) =>
		db
			.select({ id: card.id })
			.from(card)
			.where(eq(card.columnId, columnId))
			.orderBy(asc(card.position), asc(card.createdAt))
			.all()
			.map((row) => row.id);

	const current: Record<string, string[]> = { [found.column.id]: idsIn(found.column.id) };
	if (toColumnId !== found.column.id) current[toColumnId] = idsIn(toColumnId);
	const changed = moveId(current, cardId, toColumnId, index);

	db.transaction((tx) => {
		for (const [columnId, ids] of Object.entries(changed)) {
			ids.forEach((id, position) =>
				tx.update(card).set({ columnId, position }).where(eq(card.id, id)).run()
			);
		}
	});
	return true;
}
