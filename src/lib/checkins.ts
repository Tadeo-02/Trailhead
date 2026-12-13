// Pure helpers for Automatic Check-ins, shared by server and client code.
import { addDays, formatDue, isIsoDate } from './todos.ts';

export const CADENCES = ['daily', 'weekdays', 'weekly', 'biweekly'] as const;
export type Cadence = (typeof CADENCES)[number];

export const PROMPT_MAX = 300;
export const ANSWER_MAX = 50_000;

/** Weekday names, Sunday first, to match Date#getUTCDay(). */
export const WEEKDAYS = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

/** Questions offered on an empty Check-ins page. */
export const STARTER_QUESTIONS: readonly { prompt: string; cadence: Cadence; weekday: number }[] = [
	{ prompt: 'What did you work on today?', cadence: 'weekdays', weekday: 1 },
	{ prompt: 'What will you work on this week?', cadence: 'weekly', weekday: 1 },
	{ prompt: 'What did you get done this week?', cadence: 'weekly', weekday: 5 }
];

/** The schedule part of a question. */
export interface Schedule {
	cadence: Cadence;
	/** 0 = Sunday … 6 = Saturday. Used by weekly and biweekly. */
	weekday: number;
	/** YYYY-MM-DD. Nothing is asked before this date; biweekly counts its weeks from here. */
	startsOn: string;
}

/** Day of the week (0 = Sunday) of a YYYY-MM-DD date. */
export function weekdayOf(isoDate: string): number {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function daysBetween(from: string, to: string): number {
	const [y1, m1, d1] = from.split('-').map(Number);
	const [y2, m2, d2] = to.split('-').map(Number);
	return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** True when the question is asked on this date. */
export function isAskedOn(schedule: Schedule, date: string): boolean {
	if (date < schedule.startsOn) return false;
	const day = weekdayOf(date);
	switch (schedule.cadence) {
		case 'daily':
			return true;
		case 'weekdays':
			return day >= 1 && day <= 5;
		case 'weekly':
			return day === schedule.weekday;
		case 'biweekly': {
			if (day !== schedule.weekday) return false;
			// The first matching day on or after startsOn is week 0.
			const first = addDays(
				schedule.startsOn,
				(schedule.weekday - weekdayOf(schedule.startsOn) + 7) % 7
			);
			return daysBetween(first, date) % 14 === 0;
		}
	}
}

/** The latest date on or before `today` the question was asked, or null if it hasn't started. */
export function latestAsked(schedule: Schedule, today: string): string | null {
	// Every cadence repeats within 14 days.
	for (let i = 0; i < 14; i++) {
		const date = addDays(today, -i);
		if (date < schedule.startsOn) return null;
		if (isAskedOn(schedule, date)) return date;
	}
	return null;
}

/** The first date strictly after `today` the question will be asked. */
export function nextAsked(schedule: Schedule, today: string): string {
	const from = today < schedule.startsOn ? addDays(schedule.startsOn, -1) : today;
	for (let i = 1; i <= 14; i++) {
		const date = addDays(from, i);
		if (isAskedOn(schedule, date)) return date;
	}
	// Unreachable for a valid schedule.
	return addDays(from, 1);
}

/** "Every day", "Every weekday", "Every Monday", "Every other Friday". */
export function describeSchedule({
	cadence,
	weekday
}: Pick<Schedule, 'cadence' | 'weekday'>): string {
	switch (cadence) {
		case 'daily':
			return 'Every day';
		case 'weekdays':
			return 'Every weekday';
		case 'weekly':
			return `Every ${WEEKDAYS[weekday]}`;
		case 'biweekly':
			return `Every other ${WEEKDAYS[weekday]}`;
	}
}

/** Label for the day an answer belongs to: "Today", "Yesterday", "Mon, Dec 7". */
export function formatAskedOn(date: string, today: string): string {
	return formatDue(date, today);
}

/** The same label for use mid-sentence: "today", "yesterday", "Mon, Dec 7". */
export function askedOnInSentence(date: string, today: string): string {
	const label = formatDue(date, today);
	return /^(Today|Tomorrow|Yesterday)$/.test(label) ? label.toLowerCase() : label;
}

export interface QuestionInput {
	prompt: string;
	cadence: Cadence;
	weekday: number;
}

export type ParseResult<T> =
	{ ok: true; data: T } | { ok: false; errors: Partial<Record<keyof T, string>> };

function text(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

function isCadence(value: string): value is Cadence {
	return (CADENCES as readonly string[]).includes(value);
}

/** Read and validate a question from a submitted form. */
export function parseQuestionForm(form: FormData): ParseResult<QuestionInput> {
	const prompt = text(form, 'prompt');
	const cadence = text(form, 'cadence');
	const weekday = Number(text(form, 'weekday') || '1');

	const errors: Partial<Record<keyof QuestionInput, string>> = {};
	if (!prompt) errors.prompt = 'Write the question to ask.';
	else if (prompt.length > PROMPT_MAX)
		errors.prompt = `Keep the question under ${PROMPT_MAX} characters.`;
	if (!isCadence(cadence)) errors.cadence = 'Pick how often to ask.';
	if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) errors.weekday = 'Pick a day.';

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { prompt, cadence: cadence as Cadence, weekday } };
}

/** The raw question fields of a form, to refill it after a validation error. */
export function questionFormValues(form: FormData): {
	prompt: string;
	cadence: string;
	weekday: string;
} {
	const get = (key: string) => {
		const value = form.get(key);
		return typeof value === 'string' ? value : '';
	};
	return { prompt: get('prompt'), cadence: get('cadence'), weekday: get('weekday') };
}

/** Read and validate an answer: its body and the date it answers. */
export function parseAnswerForm(form: FormData): ParseResult<{ body: string; askedOn: string }> {
	const body = text(form, 'body');
	const askedOn = text(form, 'askedOn');
	if (!body) return { ok: false, errors: { body: 'Write an answer first.' } };
	if (body.length > ANSWER_MAX) return { ok: false, errors: { body: 'This answer is too long.' } };
	if (!isIsoDate(askedOn)) return { ok: false, errors: { askedOn: 'That date is not valid.' } };
	return { ok: true, data: { body, askedOn } };
}
