// Pure helpers for the Hey! inbox, shared by server and client code.
import { isTime } from './schedule.ts';

/** What kind of thing a notification is about. */
export type HeyKind = 'overdue' | 'due' | 'event' | 'milestone' | 'comment' | 'checkin';

/** Where opening a notification takes the person. Each kind maps to a route in hey-href.ts. */
export type HeyTarget =
	| { type: 'todo'; projectId: string; todoId: string }
	| { type: 'entry'; projectId: string; entryId: string }
	| { type: 'message'; projectId: string; messageId: string; commentId?: string }
	| { type: 'checkin'; projectId: string; questionId: string };

export interface HeyItem {
	/** Stable id for read state. Include whatever should make the item new again (e.g. a due date). */
	key: string;
	kind: HeyKind;
	title: string;
	/** One short line under the title, e.g. "Launch list · Overdue since Mon, Dec 8". */
	detail: string;
	projectId: string;
	projectName: string;
	/** When the item became relevant; the inbox shows the newest first. */
	at: Date;
	target: HeyTarget;
}

/** A notification as pages show it: formatted, with its link resolved. */
export interface HeyRow {
	key: string;
	kind: HeyKind;
	title: string;
	detail: string;
	projectName: string;
	href: string;
	read: boolean;
}

export interface QuietSettings {
	quietEnabled: boolean;
	quietStart: string;
	quietEnd: string;
	quietWeekends: boolean;
	pausedUntil: Date | null;
}

export const DEFAULT_QUIET: QuietSettings = {
	quietEnabled: false,
	quietStart: '18:00',
	quietEnd: '08:00',
	quietWeekends: false,
	pausedUntil: null
};

function hhmm(date: Date): string {
	return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** True when `now` falls inside the quiet hours (not counting a manual pause). */
export function inQuietHours(s: QuietSettings, now: Date): boolean {
	if (!s.quietEnabled) return false;
	const day = now.getDay();
	if (s.quietWeekends && (day === 0 || day === 6)) return true;
	const t = hhmm(now);
	if (s.quietStart === s.quietEnd) return false;
	return s.quietStart < s.quietEnd
		? t >= s.quietStart && t < s.quietEnd
		: t >= s.quietStart || t < s.quietEnd;
}

/** Next moment (after `now`) the wall clock reads `time` (HH:MM). */
function nextAt(time: string, now: Date): Date {
	const [h, m] = time.split(':').map(Number);
	const at = new Date(now);
	at.setHours(h, m, 0, 0);
	if (at <= now) at.setDate(at.getDate() + 1);
	return at;
}

/**
 * When alerts come back on, or null if they aren't paused right now.
 * A manual pause and quiet hours can overlap; the later end wins.
 */
export function pausedUntil(s: QuietSettings, now: Date): Date | null {
	let until: Date | null = s.pausedUntil && s.pausedUntil > now ? s.pausedUntil : null;
	if (inQuietHours(s, now)) {
		// Walk forward to the end of the quiet stretch (weekends can chain into weeknights).
		let end = now;
		for (let i = 0; i < 4 && inQuietHours(s, end); i++) {
			const day = end.getDay();
			if (s.quietWeekends && (day === 0 || day === 6)) {
				const monday = new Date(end);
				monday.setDate(end.getDate() + (day === 6 ? 2 : 1));
				monday.setHours(0, 0, 0, 0);
				end = monday;
			} else {
				end = nextAt(s.quietEnd, end);
			}
		}
		if (!until || end > until) until = end;
	}
	return until;
}

export const PAUSE_OPTIONS = [
	{ value: '1h', label: 'For an hour' },
	{ value: '3h', label: 'For 3 hours' },
	{ value: 'tomorrow', label: 'Until tomorrow' }
] as const;

export type PauseOption = (typeof PAUSE_OPTIONS)[number]['value'];

export function isPauseOption(value: string): value is PauseOption {
	return PAUSE_OPTIONS.some((o) => o.value === value);
}

/** When a manual pause picked now should end. "Tomorrow" means tomorrow's quiet-hours end, or 8 AM. */
export function pauseEnd(option: PauseOption, now: Date, s: QuietSettings): Date {
	if (option === '1h') return new Date(now.getTime() + 60 * 60 * 1000);
	if (option === '3h') return new Date(now.getTime() + 3 * 60 * 60 * 1000);
	const [h, m] = (s.quietEnabled ? s.quietEnd : '08:00').split(':').map(Number);
	const at = new Date(now);
	at.setDate(at.getDate() + 1);
	at.setHours(h, m, 0, 0);
	return at;
}

export type QuietFormResult =
	{ ok: true; data: Omit<QuietSettings, 'pausedUntil'> } | { ok: false; error: string };

/** Read the quiet-hours form: `enabled`, `start`, `end`, `weekends` checkboxes and HH:MM inputs. */
export function parseQuietForm(form: FormData): QuietFormResult {
	const text = (key: string) => {
		const value = form.get(key);
		return typeof value === 'string' ? value.trim() : '';
	};
	const start = text('start');
	const end = text('end');
	if (!isTime(start) || !isTime(end)) return { ok: false, error: 'Pick a start and end time.' };
	if (start === end) return { ok: false, error: 'Start and end need to be different times.' };
	return {
		ok: true,
		data: {
			quietEnabled: form.get('enabled') === 'on',
			quietStart: start,
			quietEnd: end,
			quietWeekends: form.get('weekends') === 'on'
		}
	};
}

/** Plain one-line excerpt of Markdown, for comment previews. */
export function excerpt(markdown: string, max = 120): string {
	const plain = markdown
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*(?:[#>]+|[-*+]|\d+\.)\s+/gm, '')
		.replace(/[*_`~]+/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}
