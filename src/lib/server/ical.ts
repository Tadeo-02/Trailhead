// Builds an iCalendar (RFC 5545) feed of a project's schedule, for subscribing
// from Google Calendar, Apple Calendar, Outlook or any other calendar app.
import type { ScheduleEntry } from './db/schema';
import type { DueTodo } from './schedule';
import { addDays } from '#lib/todos.ts';
import { projectMarks } from '#lib/schedule.ts';

export interface FeedInput {
	projectId: string;
	projectName: string;
	/** The project's own dates (YYYY-MM-DD), shown as all-day start and end marks. */
	projectStartsOn?: string | null;
	projectEndsOn?: string | null;
	entries: ScheduleEntry[];
	todos: DueTodo[];
	/** Base URL of the app, e.g. "http://localhost:3000", for links back to each item. */
	origin: string;
	now?: Date;
}

/** Escape a TEXT value: backslash, semicolon, comma and newlines. */
export function escapeText(value: string): string {
	return value
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r?\n/g, '\\n');
}

/** Fold a content line to at most 75 octets per line, without splitting a UTF-8 character. */
export function foldLine(line: string): string {
	const encoder = new TextEncoder();
	const parts: string[] = [];
	let current = '';
	let size = 0;
	for (const char of line) {
		const bytes = encoder.encode(char).length;
		// Continuation lines start with a space, which counts toward their 75.
		const limit = parts.length === 0 ? 75 : 74;
		if (size + bytes > limit) {
			parts.push(current);
			current = '';
			size = 0;
		}
		current += char;
		size += bytes;
	}
	parts.push(current);
	return parts.join('\r\n ');
}

const date = (iso: string) => iso.replaceAll('-', '');
const dateTime = (iso: string, time: string) => `${date(iso)}T${time.replace(':', '')}00`;

function utcStamp(d: Date): string {
	return d
		.toISOString()
		.replace(/[-:]/g, '')
		.replace(/\.\d{3}/, '');
}

function entryLines(entry: ScheduleEntry, origin: string, now: Date): string[] {
	const last = entry.endsOn ?? entry.startsOn;
	const lines = [
		'BEGIN:VEVENT',
		`UID:${entry.id}@trailhead`,
		`DTSTAMP:${utcStamp(entry.updatedAt ?? now)}`,
		`SUMMARY:${escapeText(entry.kind === 'milestone' ? `Milestone: ${entry.title}` : entry.title)}`
	];
	if (entry.startTime) {
		// Floating local times: the calendar app shows them in its own time zone.
		lines.push(`DTSTART:${dateTime(entry.startsOn, entry.startTime)}`);
		if (entry.endTime) lines.push(`DTEND:${dateTime(last, entry.endTime)}`);
		else if (entry.endsOn) lines.push(`DTEND:${dateTime(addDays(last, 1), '00:00')}`);
		else lines.push('DURATION:PT1H');
	} else {
		lines.push(`DTSTART;VALUE=DATE:${date(entry.startsOn)}`);
		lines.push(`DTEND;VALUE=DATE:${date(addDays(last, 1))}`);
		lines.push('TRANSP:TRANSPARENT');
	}
	if (entry.kind === 'milestone') lines.push('CATEGORIES:Milestone');
	if (entry.notes) lines.push(`DESCRIPTION:${escapeText(entry.notes)}`);
	lines.push(`URL:${origin}/projects/${entry.projectId}/schedule/${entry.id}`);
	lines.push('END:VEVENT');
	return lines;
}

function todoLines(item: DueTodo, projectId: string, origin: string, now: Date): string[] {
	return [
		'BEGIN:VEVENT',
		`UID:todo-${item.id}@trailhead`,
		`DTSTAMP:${utcStamp(now)}`,
		`SUMMARY:${escapeText(`${item.done ? 'Done' : 'Due'}: ${item.title}`)}`,
		`DTSTART;VALUE=DATE:${date(item.dueOn)}`,
		`DTEND;VALUE=DATE:${date(addDays(item.dueOn, 1))}`,
		'TRANSP:TRANSPARENT',
		'CATEGORIES:To-do',
		`DESCRIPTION:${escapeText(`To-do in ${item.listName}`)}`,
		`URL:${origin}/projects/${projectId}/todos/items/${item.id}`,
		'END:VEVENT'
	];
}

function projectDateLines(input: FeedInput, now: Date): string[] {
	const marks = projectMarks({
		startsOn: input.projectStartsOn ?? null,
		endsOn: input.projectEndsOn ?? null
	});
	return marks.flatMap((mark) => [
		'BEGIN:VEVENT',
		`UID:project-${input.projectId}-${mark.kind}@trailhead`,
		`DTSTAMP:${utcStamp(now)}`,
		`SUMMARY:${escapeText(`${mark.label}: ${input.projectName}`)}`,
		`DTSTART;VALUE=DATE:${date(mark.on)}`,
		`DTEND;VALUE=DATE:${date(addDays(mark.on, 1))}`,
		'TRANSP:TRANSPARENT',
		'CATEGORIES:Project',
		`URL:${input.origin}/projects/${input.projectId}`,
		'END:VEVENT'
	]);
}

/** The whole feed as text, with CRLF line endings. */
export function buildCalendar(input: FeedInput): string {
	const now = input.now ?? new Date();
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Trailhead//Schedule//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		`X-WR-CALNAME:${escapeText(`${input.projectName} · Trailhead`)}`,
		'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
		'X-PUBLISHED-TTL:PT1H',
		...projectDateLines(input, now),
		...input.entries.flatMap((e) => entryLines(e, input.origin, now)),
		...input.todos.flatMap((t) => todoLines(t, input.projectId, input.origin, now)),
		'END:VCALENDAR'
	];
	return lines.map(foldLine).join('\r\n') + '\r\n';
}
