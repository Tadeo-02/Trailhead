import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './db/schema';
import {
	card,
	cardBlocker,
	cardColumn,
	cardComment,
	cardLabels,
	type Card,
	type CardColumn,
	type CardComment
} from './db/schema';
import {
	BUILT_IN_COLUMNS,
	cardLabel,
	findLoop,
	moveId,
	sortColumns,
	type CardInput,
	type ColumnInput
} from '#lib/cards.ts';

export type Db = BetterSQLite3Database<typeof schema>;

/** A card on the board, with its labels and the ids of the cards it is blocked by. */
export interface BoardCard extends Card {
	labels: string[];
	blockedBy: string[];
	/** True while one of its blockers is not in Done. */
	blocked: boolean;
}

export interface ColumnWithCards extends CardColumn {
	cards: BoardCard[];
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

/**
 * Every column of a project's board, left to right, each with its cards in order.
 * With a label, every column still shows, holding only the cards that have it.
 */
export function getBoard(
	db: Db,
	projectId: string,
	filter: { label?: string | null } = {}
): ColumnWithCards[] {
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
	const ids = cards.map((c) => c.id);
	const labels = groupBy(
		ids.length === 0
			? []
			: db
					.select()
					.from(cardLabels)
					.where(inArray(cardLabels.cardId, ids))
					.orderBy(asc(cardLabels.name))
					.all(),
		(l) => l.cardId,
		(l) => l.name
	);
	const blockers = groupBy(
		ids.length === 0
			? []
			: db.select().from(cardBlocker).where(inArray(cardBlocker.cardId, ids)).all(),
		(b) => b.cardId,
		(b) => b.blockerId
	);
	const kindOf = new Map(columns.map((c) => [c.id, c.kind]));
	const doneIds = new Set(cards.filter((c) => kindOf.get(c.columnId) === 'done').map((c) => c.id));
	const known = new Set(ids);
	const boardCards: BoardCard[] = cards.map((c) => {
		const blockedBy = blockers.get(c.id) ?? [];
		return {
			...c,
			// A parent deleted on another computer can leave a dangling id behind after a sync.
			parentId: c.parentId && known.has(c.parentId) ? c.parentId : null,
			labels: labels.get(c.id) ?? [],
			blockedBy,
			blocked: blockedBy.some((id) => !doneIds.has(id))
		};
	});
	const shown = filter.label
		? boardCards.filter((c) => c.labels.includes(filter.label!))
		: boardCards;
	return columns.map((column) => ({
		...column,
		cards: shown.filter((c) => c.columnId === column.id)
	}));
}

function groupBy<T>(
	rows: T[],
	key: (row: T) => string,
	value: (row: T) => string
): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const row of rows) {
		const list = out.get(key(row));
		if (list) list.push(value(row));
		else out.set(key(row), [value(row)]);
	}
	return out;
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

/** Save a card's fields and, when given, replace its labels too, in one transaction. */
export function updateCard(
	db: Db,
	projectId: string,
	cardId: string,
	input: CardInput,
	labels?: string[]
): boolean {
	if (!getCard(db, projectId, cardId)) return false;
	db.transaction((tx) => {
		tx.update(card).set(input).where(eq(card.id, cardId)).run();
		if (labels) writeLabels(tx, cardId, labels);
	});
	return true;
}

export function deleteCard(db: Db, projectId: string, cardId: string): boolean {
	if (!getCard(db, projectId, cardId)) return false;
	db.transaction((tx) => {
		// db:push adds card.parent_id without its foreign key on an existing database,
		// so children are let go here rather than by "on delete set null".
		tx.update(card).set({ parentId: null }).where(eq(card.parentId, cardId)).run();
		tx.delete(card).where(eq(card.id, cardId)).run();
	});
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

// ---- Labels ----

/** Replace a card's labels (already cleaned by parseLabels). */
export function setLabels(db: Db, projectId: string, cardId: string, labels: string[]): boolean {
	if (!getCard(db, projectId, cardId)) return false;
	db.transaction((tx) => writeLabels(tx, cardId, labels));
	return true;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

function writeLabels(tx: Tx, cardId: string, labels: string[]) {
	tx.delete(cardLabels).where(eq(cardLabels.cardId, cardId)).run();
	if (labels.length > 0)
		tx.insert(cardLabels)
			.values(labels.map((name) => ({ cardId, name })))
			.run();
}

/** Every label used on a project's cards, A to Z. */
export function projectLabels(db: Db, projectId: string): string[] {
	return db
		.selectDistinct({ name: cardLabels.name })
		.from(cardLabels)
		.innerJoin(card, eq(cardLabels.cardId, card.id))
		.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
		.where(eq(cardColumn.projectId, projectId))
		.orderBy(asc(cardLabels.name))
		.all()
		.map((r) => r.name);
}

// ---- Links ----

export interface CardLinks {
	/** The parent card's id; null clears it, undefined keeps it. */
	parentId?: string | null;
	/** The whole list of blocker ids; undefined keeps it. */
	blockerIds?: string[];
}

/**
 * Set a card's parent and blockers. Every linked card must be in the same project, and
 * no link may point a card at itself or make a loop. Returns a message saying what is
 * wrong (and writes nothing), or null once saved.
 */
export function setCardLinks(
	db: Db,
	projectId: string,
	cardId: string,
	links: CardLinks
): string | null {
	const found = getCard(db, projectId, cardId);
	if (!found) return 'Card not found.';
	const cards = new Map(
		db
			.select({ card })
			.from(card)
			.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
			.where(eq(cardColumn.projectId, projectId))
			.all()
			.map(({ card: c }) => [c.id, c])
	);
	const name = (id: string) => `"${cardLabel(cards.get(id)!)}"`;

	const { parentId } = links;
	if (parentId) {
		if (!cards.has(parentId)) return 'The parent card is not in this project.';
		if (parentId === cardId) return "A card can't be its own parent.";
		const parents = new Map([...cards.values()].map((c) => [c.id, c.parentId ? [c.parentId] : []]));
		if (findLoop(parents, cardId, [parentId]))
			return `${name(parentId)} is already part of ${name(cardId)}, so it can't be its parent.`;
	}

	const blockerIds = links.blockerIds && [...new Set(links.blockerIds)];
	if (blockerIds) {
		if (blockerIds.some((id) => !cards.has(id))) return 'A blocker card is not in this project.';
		if (blockerIds.includes(cardId)) return "A card can't block itself.";
		const edges = db
			.select()
			.from(cardBlocker)
			.where(inArray(cardBlocker.cardId, [...cards.keys()]))
			.all();
		const blockedBy = new Map<string, string[]>();
		for (const e of edges)
			blockedBy.set(e.cardId, [...(blockedBy.get(e.cardId) ?? []), e.blockerId]);
		const loop = findLoop(blockedBy, cardId, blockerIds);
		if (loop) return `${name(loop)} is already blocked by ${name(cardId)}, so it can't block it.`;
	}

	db.transaction((tx) => {
		if (parentId !== undefined) tx.update(card).set({ parentId }).where(eq(card.id, cardId)).run();
		if (blockerIds) {
			tx.delete(cardBlocker).where(eq(cardBlocker.cardId, cardId)).run();
			if (blockerIds.length > 0)
				tx.insert(cardBlocker)
					.values(blockerIds.map((blockerId) => ({ cardId, blockerId })))
					.run();
		}
	});
	return null;
}

export interface LinkedCard extends CardWithColumn {
	/** For a blocker: true until its card is in Done. */
	open: boolean;
}

export interface CardDetail extends CardWithColumn {
	labels: string[];
	parent: LinkedCard | null;
	children: LinkedCard[];
	blockedBy: LinkedCard[];
	/** The cards this one blocks. */
	blocking: LinkedCard[];
	blocked: boolean;
	comments: CardComment[];
}

/** One card with everything around it: labels, links and comments. Only if it is in the project. */
export function getCardDetail(db: Db, projectId: string, cardId: string): CardDetail | undefined {
	const found = getCard(db, projectId, cardId);
	if (!found) return undefined;
	const linked = (rows: CardWithColumn[]): LinkedCard[] =>
		rows.map((r) => ({ ...r, open: r.column.kind !== 'done' }));
	const inProject = eq(cardColumn.projectId, projectId);

	const parent = found.card.parentId ? getCard(db, projectId, found.card.parentId) : undefined;
	const children = db
		.select({ card, column: cardColumn })
		.from(card)
		.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
		.where(and(eq(card.parentId, cardId), inProject))
		.orderBy(asc(card.createdAt))
		.all();
	const blockedBy = db
		.select({ card, column: cardColumn })
		.from(cardBlocker)
		.innerJoin(card, eq(cardBlocker.blockerId, card.id))
		.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
		.where(and(eq(cardBlocker.cardId, cardId), inProject))
		.orderBy(asc(card.createdAt))
		.all();
	const blocking = db
		.select({ card, column: cardColumn })
		.from(cardBlocker)
		.innerJoin(card, eq(cardBlocker.cardId, card.id))
		.innerJoin(cardColumn, eq(card.columnId, cardColumn.id))
		.where(and(eq(cardBlocker.blockerId, cardId), inProject))
		.orderBy(asc(card.createdAt))
		.all();
	const labels = db
		.select({ name: cardLabels.name })
		.from(cardLabels)
		.where(eq(cardLabels.cardId, cardId))
		.orderBy(asc(cardLabels.name))
		.all()
		.map((r) => r.name);
	const comments = db
		.select()
		.from(cardComment)
		.where(eq(cardComment.cardId, cardId))
		.orderBy(asc(cardComment.createdAt), asc(cardComment.id))
		.all();
	const blockers = linked(blockedBy);
	return {
		...found,
		labels,
		parent: parent ? linked([parent])[0] : null,
		children: linked(children),
		blockedBy: blockers,
		blocking: linked(blocking),
		blocked: blockers.some((b) => b.open),
		comments
	};
}

// ---- Comments ----

export function addCardComment(
	db: Db,
	projectId: string,
	cardId: string,
	body: string,
	now: Date = new Date()
): CardComment | undefined {
	if (!getCard(db, projectId, cardId)) return undefined;
	return db.insert(cardComment).values({ cardId, body, createdAt: now }).returning().get();
}

/** Where-clause for a comment that sits on a card of the project. */
function commentInProject(projectId: string, cardId: string, commentId: string) {
	return and(
		eq(cardComment.id, commentId),
		eq(cardComment.cardId, cardId),
		sql`exists (select 1 from ${card} inner join ${cardColumn} on ${cardColumn.id} = ${card.columnId} where ${card.id} = ${cardComment.cardId} and ${cardColumn.projectId} = ${projectId})`
	);
}

export function updateCardComment(
	db: Db,
	projectId: string,
	cardId: string,
	commentId: string,
	body: string,
	now: Date = new Date()
): boolean {
	const result = db
		.update(cardComment)
		.set({ body, updatedAt: now })
		.where(commentInProject(projectId, cardId, commentId))
		.run();
	return result.changes > 0;
}

export function deleteCardComment(
	db: Db,
	projectId: string,
	cardId: string,
	commentId: string
): boolean {
	const result = db
		.delete(cardComment)
		.where(commentInProject(projectId, cardId, commentId))
		.run();
	return result.changes > 0;
}
