// Pure helpers for the Lineup: all projects side by side on a multi-week timeline.
import { WEEK_STARTS_ON, daysBetween, weekday } from './schedule';
import { addDays, isIsoDate } from './todos';

/** How many weeks the Lineup shows at once, and how far the arrows move it. */
export const LINEUP_WEEKS = 12;
export const LINEUP_STEP_WEEKS = 4;

/** Something that runs over dates: a project with a start and an optional (inclusive) end. */
export interface Span {
	startsOn: string;
	/** null means ongoing: it runs past the end of any window. */
	endsOn: string | null;
}

export interface LineupWindow {
	/** First day shown, always a week start. */
	from: string;
	/** Last day shown, inclusive. */
	to: string;
	days: number;
	/** The first day of each week shown. */
	weeks: string[];
}

/** The start of the week holding `date`. */
export function weekStart(date: string): string {
	return addDays(date, -((weekday(date) - WEEK_STARTS_ON + 7) % 7));
}

/** Where the Lineup starts by default: the week before this one, so recent work stays in view. */
export function defaultFrom(today: string): string {
	return addDays(weekStart(today), -7);
}

/** The window's first day from a `?from=` value, snapped to a week start; bad values fall back. */
export function parseFrom(value: string | null, today: string): string {
	return value && isIsoDate(value) ? weekStart(value) : defaultFrom(today);
}

export function lineupWindow(from: string, weeks = LINEUP_WEEKS): LineupWindow {
	const days = weeks * 7;
	return {
		from,
		to: addDays(from, days - 1),
		days,
		weeks: Array.from({ length: weeks }, (_, i) => addDays(from, i * 7))
	};
}

/** True when a span runs on any day of the window. */
export function inWindow(span: Span, win: LineupWindow): boolean {
	return span.startsOn <= win.to && (span.endsOn === null || span.endsOn >= win.from);
}

export interface Bar {
	/** Offset and width as percentages of the window. */
	left: number;
	width: number;
	/** The span started before the window / goes on past it. */
	openStart: boolean;
	openEnd: boolean;
}

/** Where a span's bar sits in the window, or null when it's out of view. */
export function barFor(span: Span, win: LineupWindow): Bar | null {
	if (!inWindow(span, win)) return null;
	const first = span.startsOn < win.from ? win.from : span.startsOn;
	const last = span.endsOn === null || span.endsOn > win.to ? win.to : span.endsOn;
	const start = daysBetween(win.from, first);
	const length = daysBetween(first, last) + 1;
	return {
		left: (start / win.days) * 100,
		width: (length / win.days) * 100,
		openStart: span.startsOn < win.from,
		openEnd: span.endsOn === null || span.endsOn > win.to
	};
}

/** The middle of a day as a percentage of the window, or null when the day is out of view. */
export function dayCenter(date: string, win: LineupWindow): number | null {
	if (date < win.from || date > win.to) return null;
	return ((daysBetween(win.from, date) + 0.5) / win.days) * 100;
}

/** A run of days in the window with the same set of projects going on. */
export interface Stretch<T> {
	from: string;
	/** Inclusive. */
	to: string;
	items: T[];
}

/**
 * Split the window into runs of days by which spans are going on, leaving out
 * days with nothing. Items keep the order they were given in.
 */
export function stretches<T extends Span>(spans: readonly T[], win: LineupWindow): Stretch<T>[] {
	const runs: Stretch<T>[] = [];
	let current: Stretch<T> | null = null;
	for (let i = 0; i < win.days; i++) {
		const day = addDays(win.from, i);
		const items = spans.filter((s) => s.startsOn <= day && (s.endsOn === null || s.endsOn >= day));
		const same =
			current !== null &&
			current.items.length === items.length &&
			current.items.every((item, k) => item === items[k]);
		if (same) current!.to = day;
		else {
			current = items.length ? { from: day, to: day, items } : null;
			if (current) runs.push(current);
		}
	}
	return runs;
}

/** The stretches where two or more spans run at once, neighbours with the same set merged. */
export function overlaps<T extends Span>(spans: readonly T[], win: LineupWindow): Stretch<T>[] {
	return stretches(spans, win).filter((s) => s.items.length > 1);
}

/** "Dec 14" or, in another year than `today`, "Dec 14, 2027". */
export function shortDate(date: string, today: string): string {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
		timeZone: 'UTC'
	});
}

/**
 * "Dec 1 – Jan 20, 2027", "Dec 1" for a single day, "From Dec 1" when ongoing.
 * A year shows only where it differs from `today`'s, and once when both ends share it.
 */
export function spanLabel(span: Span, today: string): string {
	if (span.endsOn === null) return `From ${shortDate(span.startsOn, today)}`;
	if (span.endsOn === span.startsOn) return shortDate(span.startsOn, today);
	const sameYear = span.startsOn.slice(0, 4) === span.endsOn.slice(0, 4);
	// Passing the end as "today" leaves the year off the start when both ends share it.
	const start = shortDate(span.startsOn, sameYear ? span.endsOn : today);
	return `${start} – ${shortDate(span.endsOn, today)}`;
}

/** A label for each week column: the day of the month, with the month name on the first week of a month. */
export function weekLabels(
	win: LineupWindow
): { date: string; day: string; month: string | null }[] {
	return win.weeks.map((date, i) => {
		const newMonth = i === 0 || date.slice(5, 7) !== win.weeks[i - 1].slice(5, 7);
		const [y, m, d] = date.split('-').map(Number);
		const month = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
			month: 'short',
			year: i === 0 || date.slice(0, 4) !== win.weeks[i - 1].slice(0, 4) ? 'numeric' : undefined,
			timeZone: 'UTC'
		});
		return { date, day: String(d), month: newMonth ? month : null };
	});
}
