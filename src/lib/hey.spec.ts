import { describe, expect, it } from 'vitest';
import {
	DEFAULT_QUIET,
	excerpt,
	inQuietHours,
	parseQuietForm,
	pauseEnd,
	pausedUntil,
	type QuietSettings
} from './hey';

// Local-time dates: Dec 15 2026 is a Tuesday, Dec 19 a Saturday.
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const quiet: QuietSettings = { ...DEFAULT_QUIET, quietEnabled: true };

describe('quiet hours', () => {
	it('are off unless switched on', () => {
		expect(inQuietHours(DEFAULT_QUIET, at(15, 23))).toBe(false);
	});

	it('wrap past midnight', () => {
		expect(inQuietHours(quiet, at(15, 17, 59))).toBe(false);
		expect(inQuietHours(quiet, at(15, 18))).toBe(true);
		expect(inQuietHours(quiet, at(16, 7, 59))).toBe(true);
		expect(inQuietHours(quiet, at(16, 8))).toBe(false);
	});

	it('work within a day', () => {
		const lunch = { ...quiet, quietStart: '12:00', quietEnd: '13:00' };
		expect(inQuietHours(lunch, at(15, 12, 30))).toBe(true);
		expect(inQuietHours(lunch, at(15, 13))).toBe(false);
	});

	it('can cover the weekend', () => {
		const weekends = { ...quiet, quietWeekends: true };
		expect(inQuietHours(weekends, at(19, 12))).toBe(true);
		expect(inQuietHours(quiet, at(19, 12))).toBe(false);
	});
});

describe('pausedUntil', () => {
	it('is null when nothing is paused', () => {
		expect(pausedUntil(quiet, at(15, 12))).toBeNull();
	});

	it('ends at the end of quiet hours', () => {
		expect(pausedUntil(quiet, at(15, 22))).toEqual(at(16, 8));
		expect(pausedUntil(quiet, at(16, 6))).toEqual(at(16, 8));
	});

	it('runs a weekend into Monday morning', () => {
		const weekends = { ...quiet, quietWeekends: true };
		// Friday night → Saturday → Sunday → Monday 00:00 is still quiet → Monday 8am.
		expect(pausedUntil(weekends, at(18, 20))).toEqual(at(21, 8));
	});

	it('honors a manual pause, and the later end wins', () => {
		const paused = { ...DEFAULT_QUIET, pausedUntil: at(15, 14) };
		expect(pausedUntil(paused, at(15, 12))).toEqual(at(15, 14));
		expect(pausedUntil(paused, at(15, 15))).toBeNull();
		expect(pausedUntil({ ...quiet, pausedUntil: at(16, 10) }, at(15, 22))).toEqual(at(16, 10));
	});
});

describe('pauseEnd', () => {
	it('adds hours or waits for tomorrow morning', () => {
		expect(pauseEnd('1h', at(15, 12), DEFAULT_QUIET)).toEqual(at(15, 13));
		expect(pauseEnd('3h', at(15, 12), DEFAULT_QUIET)).toEqual(at(15, 15));
		expect(pauseEnd('tomorrow', at(15, 12), DEFAULT_QUIET)).toEqual(at(16, 8));
		expect(pauseEnd('tomorrow', at(15, 12), { ...quiet, quietEnd: '09:30' })).toEqual(
			at(16, 9, 30)
		);
	});
});

describe('parseQuietForm', () => {
	const form = (fields: Record<string, string>) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(fields)) f.set(k, v);
		return f;
	};

	it('reads the fields', () => {
		expect(parseQuietForm(form({ enabled: 'on', start: '19:00', end: '07:30' }))).toEqual({
			ok: true,
			data: { quietEnabled: true, quietStart: '19:00', quietEnd: '07:30', quietWeekends: false }
		});
	});

	it('rejects bad or equal times', () => {
		expect(parseQuietForm(form({ start: '25:00', end: '07:00' })).ok).toBe(false);
		expect(parseQuietForm(form({ start: '07:00', end: '07:00' })).ok).toBe(false);
	});
});

describe('excerpt', () => {
	it('flattens Markdown to one line', () => {
		expect(excerpt('# Hi\n\n- **one** to-do\n- [link](https://x.y)')).toBe('Hi one to-do link');
	});

	it('cuts long text', () => {
		expect(excerpt('a'.repeat(200), 10)).toBe('aaaaaaaaa…');
	});
});
