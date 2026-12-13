// Pure helpers for to-dos, shared by server and client code.

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
	if (!ISO_DATE.test(value)) return false;
	const [y, m, d] = value.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Today's date in local time, as YYYY-MM-DD. */
export function localIsoDate(now: Date = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

/** Add whole days to a YYYY-MM-DD date. */
export function addDays(isoDate: string, days: number): string {
	const [y, m, d] = isoDate.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d + days));
	return date.toISOString().slice(0, 10);
}

/** How urgent a due date is, relative to today. "soon" means within the next 7 days. */
export function dueStatus(dueOn: string, today: string): DueStatus {
	if (dueOn < today) return 'overdue';
	if (dueOn === today) return 'today';
	if (dueOn <= addDays(today, 7)) return 'soon';
	return 'later';
}

/** Short human label for a due date, e.g. "Today", "Tomorrow", "Mon, Dec 14". */
export function formatDue(dueOn: string, today: string): string {
	if (dueOn === today) return 'Today';
	if (dueOn === addDays(today, 1)) return 'Tomorrow';
	if (dueOn === addDays(today, -1)) return 'Yesterday';
	const [y, m, d] = dueOn.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	const sameYear = dueOn.slice(0, 4) === today.slice(0, 4);
	return date.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		year: sameYear ? undefined : 'numeric',
		timeZone: 'UTC'
	});
}

export interface TodoInput {
	title: string;
	notes: string | null;
	dueOn: string | null;
}

export type ParseResult<T> =
	{ ok: true; data: T } | { ok: false; errors: Partial<Record<keyof T, string>> };

function optionalText(form: FormData, key: string): string | null {
	const value = form.get(key);
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed === '' ? null : trimmed;
}

/** Read and validate the to-do fields from a submitted form. */
export function parseTodoForm(form: FormData): ParseResult<TodoInput> {
	const title = optionalText(form, 'title');
	const notes = optionalText(form, 'notes');
	const dueOn = optionalText(form, 'dueOn');

	const errors: Partial<Record<keyof TodoInput, string>> = {};
	if (!title) errors.title = 'Give the to-do a title.';
	else if (title.length > 500) errors.title = 'Keep the title under 500 characters.';
	if (dueOn && !isIsoDate(dueOn)) errors.dueOn = 'Use a valid date.';

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { title: title!, notes, dueOn } };
}

export interface ListInput {
	name: string;
	description: string | null;
}

/** Read and validate the to-do list fields from a submitted form. */
export function parseListForm(form: FormData): ParseResult<ListInput> {
	const name = optionalText(form, 'name');
	const description = optionalText(form, 'description');
	if (!name) return { ok: false, errors: { name: 'Give the list a name.' } };
	if (name.length > 200)
		return { ok: false, errors: { name: 'Keep the name under 200 characters.' } };
	return { ok: true, data: { name, description } };
}
