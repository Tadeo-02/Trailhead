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

/** Columns left to right: Triage, the custom ones in order, Done, then Not now. */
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

	const errors: Partial<Record<keyof CardInput, string>> = {};
	if (!title) errors.title = 'Give the card a title.';
	else if (title.length > 500) errors.title = 'Keep the title under 500 characters.';
	if (dueOn && !isIsoDate(dueOn)) errors.dueOn = 'Use a valid date.';

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { title: title!, notes, dueOn } };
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
