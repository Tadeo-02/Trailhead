// Pure helpers for the Schedule tool, shared by server and client code.
import { addDays, isIsoDate, type ParseResult } from './todos';

export type EntryKind = 'event' | 'milestone';

export interface EntryInput {
	kind: EntryKind;
	title: string;
	notes: string | null;
	startsOn: string;
	/** Inclusive last day, or null for a one-day entry. */
	endsOn: string | null;
	/** HH:MM, or null for all day. */
	startTime: string | null;
	endTime: string | null;
}

/** 0 = Sunday. The month grid starts its weeks on this day. */
export const WEEK_STARTS_ON = 0;

const MONTH = /^\d{4}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** True for a month written as YYYY-MM. */
export function isMonth(value: string): boolean {
	if (!MONTH.test(value)) return false;
	const m = Number(value.slice(5));
	return m >= 1 && m <= 12;
}

/** True for a 24-hour time written as HH:MM. */
export function isTime(value: string): boolean {
	return TIME.test(value);
}

/** Move a YYYY-MM month by whole months. */
export function addMonths(month: string, months: number): string {
	const [y, m] = month.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1 + months, 1));
	return date.toISOString().slice(0, 7);
}

/** Day of the week for a YYYY-MM-DD date, 0 = Sunday. */
export function weekday(isoDate: string): number {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
	const toUtc = (s: string) => {
		const [y, m, d] = s.split('-').map(Number);
		return Date.UTC(y, m - 1, d);
	};
	return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/**
 * The weeks shown for a month: full weeks from the one holding the 1st to the one
 * holding the last day, as YYYY-MM-DD dates.
 */
export function monthGrid(month: string): string[][] {
	const first = `${month}-01`;
	const last = addDays(`${addMonths(month, 1)}-01`, -1);
	const start = addDays(first, -((weekday(first) - WEEK_STARTS_ON + 7) % 7));
	const end = addDays(last, (WEEK_STARTS_ON + 6 - weekday(last) + 7) % 7);
	const weeks: string[][] = [];
	for (let day = start; day <= end;) {
		const week: string[] = [];
		for (let i = 0; i < 7; i++) {
			week.push(day);
			day = addDays(day, 1);
		}
		weeks.push(week);
	}
	return weeks;
}

/** Weekday names in grid order, e.g. ["Sun", "Mon", …]. */
export function weekdayNames(): string[] {
	// 2026-11-01 is a Sunday.
	return Array.from({ length: 7 }, (_, i) =>
		new Date(Date.UTC(2026, 10, 1 + ((WEEK_STARTS_ON + i) % 7))).toLocaleDateString('en-US', {
			weekday: 'short',
			timeZone: 'UTC'
		})
	);
}

/** "December 2026" */
export function formatMonth(month: string): string {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

/** "Mon, Dec 14" (year added when it differs from `today`'s). */
export function formatDay(isoDate: string, today: string): string {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		year: isoDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
		timeZone: 'UTC'
	});
}

/** "9:30am" from "09:30". */
export function formatTime(time: string): string {
	const [h, m] = time.split(':').map(Number);
	const suffix = h < 12 ? 'am' : 'pm';
	const hour = h % 12 === 0 ? 12 : h % 12;
	return m === 0 ? `${hour}${suffix}` : `${hour}:${String(m).padStart(2, '0')}${suffix}`;
}

/** The last day an entry covers. */
export function lastDay(entry: { startsOn: string; endsOn: string | null }): string {
	return entry.endsOn ?? entry.startsOn;
}

/** True if the entry is on the calendar on `day`. */
export function coversDay(
	entry: { startsOn: string; endsOn: string | null },
	day: string
): boolean {
	return entry.startsOn <= day && day <= lastDay(entry);
}

/** A project's own start or end date, shown on its calendar next to its entries. */
export interface ProjectMark {
	kind: 'start' | 'end' | 'single';
	on: string;
	label: string;
}

/**
 * The project's start and end dates (set in its settings) as calendar marks. A project
 * with no end is ongoing and gets only a start mark; one that starts and ends on the
 * same day gets a single mark.
 */
export function projectMarks(project: {
	startsOn: string | null;
	endsOn: string | null;
}): ProjectMark[] {
	const { startsOn, endsOn } = project;
	if (!startsOn) return [];
	if (endsOn === startsOn)
		return [{ kind: 'single', on: startsOn, label: 'Project starts and ends' }];
	const marks: ProjectMark[] = [{ kind: 'start', on: startsOn, label: 'Project starts' }];
	if (endsOn) marks.push({ kind: 'end', on: endsOn, label: 'Project ends' });
	return marks;
}

function optionalText(form: FormData, key: string): string | null {
	const value = form.get(key);
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed === '' ? null : trimmed;
}

/** Read and validate an event or milestone from a submitted form. */
export function parseEntryForm(form: FormData): ParseResult<EntryInput> {
	const kind: EntryKind = form.get('kind') === 'milestone' ? 'milestone' : 'event';
	const title = optionalText(form, 'title');
	const notes = optionalText(form, 'notes');
	const startsOn = optionalText(form, 'startsOn');
	let endsOn = optionalText(form, 'endsOn');
	// Milestones are always all day; an event without a start time is too.
	const startTime = kind === 'milestone' ? null : optionalText(form, 'startTime');
	let endTime = kind === 'milestone' ? null : optionalText(form, 'endTime');

	const errors: Partial<Record<keyof EntryInput, string>> = {};
	if (!title) errors.title = 'Give it a title.';
	else if (title.length > 500) errors.title = 'Keep the title under 500 characters.';

	if (!startsOn) errors.startsOn = 'Pick a date.';
	else if (!isIsoDate(startsOn)) errors.startsOn = 'Use a valid date.';

	if (kind === 'milestone' || endsOn === startsOn) endsOn = null;
	if (endsOn) {
		if (!isIsoDate(endsOn)) errors.endsOn = 'Use a valid date.';
		else if (startsOn && endsOn < startsOn) errors.endsOn = 'End on or after the start date.';
	}

	if (startTime && !isTime(startTime)) errors.startTime = 'Use a time like 09:30.';
	if (endTime && !isTime(endTime)) errors.endTime = 'Use a time like 17:00.';
	if (endTime && !startTime) errors.startTime = 'Add a start time too.';
	if (
		startTime &&
		endTime &&
		isTime(startTime) &&
		isTime(endTime) &&
		!endsOn &&
		endTime <= startTime
	) {
		errors.endTime = 'End after it starts.';
	}
	if (!startTime) endTime = null;

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return {
		ok: true,
		data: { kind, title: title!, notes, startsOn: startsOn!, endsOn, startTime, endTime }
	};
}
