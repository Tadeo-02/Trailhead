// Pure helpers for the Card Table, shared by server and client code.
import { isIsoDate, type ParseResult } from './todos';

/** Built-in columns every board has, plus the person's own ("custom"). */
export type ColumnKind = 'triage' | 'not_now' | 'done' | 'custom';

/** The built-in columns, with their default names, created with a new board. */
export const BUILT_IN_COLUMNS: { kind: Exclude<ColumnKind, 'custom'>; name: string }[] = [
	{ kind: 'triage', name: 'Triage' },
	{ kind: 'done', name: 'Done' },
	{ kind: 'not_now', name: 'Not now' }
];

/** Columns in data order: Triage, the custom ones in order, Done, then Not now. */
const KIND_ORDER: Record<ColumnKind, number> = { triage: 0, custom: 1, done: 2, not_now: 3 };

export function sortColumns<T extends { kind: string; position: number }>(columns: T[]): T[] {
	return [...columns].sort(
		(a, b) =>
			KIND_ORDER[a.kind as ColumnKind] - KIND_ORDER[b.kind as ColumnKind] || a.position - b.position
	);
}

export interface CardInput {
	title: string;
	notes: string | null;
	dueOn: string | null;
	/** Short story id such as "HU-01". */
	storyId: string | null;
	/** One-line status note, e.g. "Done in v0.2" or "Blocked on word list". */
	status: string | null;
	sideNote: string | null;
	/** Acceptance criteria, one per line, without their "AC-n:" labels. */
	criteria: string | null;
}

const AC_LABEL = /^(?:[-*•]\s*)?(?:\[[ xX]\]\s*)?(?:AC[-\s]?\d+\s*[:.)-]\s*)?/i;

/**
 * Acceptance criteria as a list: one per non-blank line, with bullets and any
 * "AC-3:" label taken off, since the app numbers them itself.
 */
export function criteriaList(text: string | null | undefined): string[] {
	if (!text) return [];
	return text
		.split(/\r?\n/)
		.map((line) => line.trim().replace(AC_LABEL, '').trim())
		.filter((line) => line !== '');
}

/** Store a list of criteria as text, one per line (null when empty). */
export function criteriaText(list: readonly string[] | null | undefined): string | null {
	const clean = criteriaList((list ?? []).join('\n'));
	return clean.length === 0 ? null : clean.join('\n');
}

/** The label of the nth criterion, counted from 0: "AC-1", "AC-2"… */
export const criterionLabel = (index: number) => `AC-${index + 1}`;

/** "HU-01 · Iniciar partida", or just the title for a card without a story id. */
export function cardLabel(card: { title: string; storyId: string | null }): string {
	return card.storyId ? `${card.storyId} · ${card.title}` : card.title;
}

export interface ColumnInput {
	name: string;
}

function optionalText(form: FormData, key: string): string | null {
	const value = form.get(key);
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed === '' ? null : trimmed;
}

/** Read and validate the card fields from a submitted form. */
export function parseCardForm(form: FormData): ParseResult<CardInput> {
	const title = optionalText(form, 'title');
	const notes = optionalText(form, 'notes');
	const dueOn = optionalText(form, 'dueOn');
	const storyId = optionalText(form, 'storyId');
	const status = optionalText(form, 'status');
	const sideNote = optionalText(form, 'sideNote');
	const criteria = criteriaText([optionalText(form, 'criteria') ?? '']);

	const errors: Partial<Record<keyof CardInput, string>> = {};
	if (!title) errors.title = 'Give the card a title.';
	else if (title.length > 500) errors.title = 'Keep the title under 500 characters.';
	if (dueOn && !isIsoDate(dueOn)) errors.dueOn = 'Use a valid date.';
	if (storyId && storyId.length > 20) errors.storyId = 'Keep the story id under 20 characters.';
	if (status && status.length > 200) errors.status = 'Keep the status under 200 characters.';

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return {
		ok: true,
		data: { title: title!, notes, dueOn, storyId, status, sideNote, criteria }
	};
}

/** Read and validate a column name from a submitted form. */
export function parseColumnForm(form: FormData): ParseResult<ColumnInput> {
	const name = optionalText(form, 'name');
	if (!name) return { ok: false, errors: { name: 'Give the column a name.' } };
	if (name.length > 100)
		return { ok: false, errors: { name: 'Keep the name under 100 characters.' } };
	return { ok: true, data: { name } };
}

/**
 * Move `id` within ordered card ids: out of wherever it is and into `to` at `index`.
 * Returns the new id order of every column that changed.
 */
export function moveId(
	columns: Record<string, string[]>,
	id: string,
	to: string,
	index: number
): Record<string, string[]> {
	const changed: Record<string, string[]> = {};
	for (const [columnId, ids] of Object.entries(columns)) {
		if (ids.includes(id)) changed[columnId] = ids.filter((x) => x !== id);
	}
	const target = [...(changed[to] ?? columns[to] ?? [])];
	const at = Math.max(0, Math.min(index, target.length));
	target.splice(at, 0, id);
	changed[to] = target;
	return changed;
}

export const LABEL_MAX = 40;

/**
 * Check and clean a card's labels: trimmed, lowercase, blanks dropped, each once,
 * in the order given. Commas aren't allowed, since the app's form separates labels with them.
 */
export function parseLabels(list: readonly string[]): ParseResult<{ labels: string[] }> {
	const labels: string[] = [];
	for (const raw of list) {
		const label = raw.trim().toLowerCase();
		if (label === '') continue;
		if (label.includes(','))
			return { ok: false, errors: { labels: `"${raw.trim()}": a label can't contain a comma.` } };
		if (label.length > LABEL_MAX)
			return {
				ok: false,
				errors: { labels: `"${raw.trim()}": keep labels under ${LABEL_MAX} characters.` }
			};
		if (!labels.includes(label)) labels.push(label);
	}
	return { ok: true, data: { labels } };
}

/** Read the labels of the card form: one text field, labels separated by commas. */
export function parseLabelsForm(form: FormData): ParseResult<{ labels: string[] }> {
	const value = form.get('labels');
	return parseLabels(typeof value === 'string' ? value.split(',') : []);
}

/** A label as typed into a filter or a link: cleaned the same way, or null when blank. */
export function labelKey(value: string | null | undefined): string | null {
	const label = value?.trim().toLowerCase() ?? '';
	return label === '' ? null : label;
}

/**
 * Would linking `from` to each of `to` make a loop, given the links that exist?
 * `links` maps a card id to the ids it already points at (its parent, or its blockers).
 * Returns the first id in `to` that leads back to `from` (or is `from`), else null.
 */
export function findLoop(
	links: ReadonlyMap<string, readonly string[]>,
	from: string,
	to: readonly string[]
): string | null {
	for (const start of to) {
		const seen = new Set<string>();
		const stack = [start];
		while (stack.length > 0) {
			const id = stack.pop()!;
			if (id === from) return start;
			if (seen.has(id)) continue;
			seen.add(id);
			stack.push(...(links.get(id) ?? []));
		}
	}
	return null;
}

/**
 * Turn a drop place counted among the cards shown (a filtered column) into a place in
 * the whole column: just before the shown card it landed on, or just after the last shown
 * card. `allIds` and `shownIds` are in column order and leave out the card being moved.
 */
export function fullIndex(
	allIds: readonly string[],
	shownIds: readonly string[],
	index: number
): number {
	if (shownIds.length === 0) return allIds.length;
	if (index < shownIds.length) return allIds.indexOf(shownIds[Math.max(0, index)]);
	return allIds.indexOf(shownIds[shownIds.length - 1]) + 1;
}

/** A card's place on screen, as `getBoundingClientRect()` gives it. */
export interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

/** Which side of a card the drop line shows on. */
export type DropSide = 'before' | 'after';

/**
 * Where a drop lands in a list of cards. `index` counts the cards other than the one being
 * moved. `lineAfter` means the drop line shows after the card before `index` (the end of a
 * row) instead of before the card at `index`.
 */
export interface DropSpot {
	index: number;
	lineAfter: boolean;
}

/**
 * Where a card dropped at `x`, `y` lands among cards that sit side by side and wrap onto
 * rows, like Triage. `boxes` are the cards in column order, leaving out the card being moved.
 * Above the first row it lands at the start. Otherwise the pointer picks a row by height (the
 * gap under a row counts with the row below), then a place in it: before the first card whose
 * middle is right of the pointer, else at the row's end.
 */
export function wrapDropAt(boxes: readonly Box[], x: number, y: number): DropSpot {
	// Nothing there, or the pointer is above the first row (over Triage's head): the very start.
	if (boxes.length === 0 || y < boxes[0].top) return { index: 0, lineAfter: false };

	// Rows of card indexes: a card starts a new row when it sits wholly below the row so far.
	const rows: { first: number; last: number; bottom: number }[] = [];
	boxes.forEach((box, i) => {
		const row = rows.at(-1);
		if (row && box.top < row.bottom) {
			row.last = i;
			row.bottom = Math.max(row.bottom, box.bottom);
		} else rows.push({ first: i, last: i, bottom: box.bottom });
	});

	const row = rows.find((r) => y < r.bottom) ?? rows.at(-1)!;
	for (let i = row.first; i <= row.last; i++) {
		const box = boxes[i];
		if (x < (box.left + box.right) / 2) return { index: i, lineAfter: false };
	}
	return { index: row.last + 1, lineAfter: true };
}

/**
 * Which card shows the drop line for `spot`, and on which side. `ids` are the cards in order,
 * leaving out the card being moved. Null when there is no card to draw it on.
 */
export function dropMark(
	ids: readonly string[],
	spot: DropSpot
): { id: string; side: DropSide } | null {
	if (!spot.lineAfter && spot.index < ids.length) return { id: ids[spot.index], side: 'before' };
	const id = ids[Math.min(spot.index, ids.length) - 1];
	return id === undefined ? null : { id, side: 'after' };
}

/**
 * The board's sections as shown: Triage across the top, the custom columns in order below it,
 * and the strips on the right, Done first, then Not now. Display only: the columns keep their
 * kinds and their order in the data.
 */
export function boardSections<T extends { kind: string }>(
	columns: readonly T[]
): { triage: T | undefined; customColumns: T[]; strips: T[] } {
	return {
		triage: columns.find((c) => c.kind === 'triage'),
		customColumns: columns.filter((c) => c.kind === 'custom'),
		strips: (['done', 'not_now'] as const).flatMap((kind) => columns.filter((c) => c.kind === kind))
	};
}

/** A place past any column's end; moving a card there puts it at the bottom. */
export const DROP_AT_BOTTOM = Number.MAX_SAFE_INTEGER;

/**
 * What a drop sends to the server. A card dropped on a folded strip goes to the bottom of the
 * whole column, so it sends no label filter. Otherwise the place shown (counted among the cards
 * on screen) and the label filter, if any, so the server can place it in the whole column.
 */
export function dropRequest(
	folded: boolean,
	index: number,
	label: string | null
): { index: number; label: string | null } {
	return folded ? { index: DROP_AT_BOTTOM, label: null } : { index, label };
}
