import { describe, expect, it } from 'vitest';
import {
	describeSchedule,
	isAskedOn,
	latestAsked,
	nextAsked,
	parseAnswerForm,
	parseQuestionForm,
	weekdayOf,
	type Schedule
} from './checkins';

// 2026-12-13 is a Sunday.
const SUN = '2026-12-13';

function form(values: Record<string, string>): FormData {
	const f = new FormData();
	for (const [k, v] of Object.entries(values)) f.set(k, v);
	return f;
}

describe('check-in schedules', () => {
	it('knows the weekday of a date', () => {
		expect(weekdayOf(SUN)).toBe(0);
		expect(weekdayOf('2026-12-18')).toBe(5);
	});

	it('asks daily questions every day from the start date', () => {
		const s: Schedule = { cadence: 'daily', weekday: 1, startsOn: '2026-12-10' };
		expect(isAskedOn(s, '2026-12-09')).toBe(false);
		expect(isAskedOn(s, '2026-12-10')).toBe(true);
		expect(isAskedOn(s, SUN)).toBe(true);
	});

	it('skips weekends for weekday questions', () => {
		const s: Schedule = { cadence: 'weekdays', weekday: 1, startsOn: '2026-12-01' };
		expect(isAskedOn(s, SUN)).toBe(false);
		expect(isAskedOn(s, '2026-12-12')).toBe(false);
		expect(isAskedOn(s, '2026-12-11')).toBe(true);
		expect(latestAsked(s, SUN)).toBe('2026-12-11');
		expect(nextAsked(s, SUN)).toBe('2026-12-14');
	});

	it('asks weekly questions on their weekday', () => {
		const s: Schedule = { cadence: 'weekly', weekday: 5, startsOn: '2026-12-01' };
		expect(latestAsked(s, SUN)).toBe('2026-12-11');
		expect(latestAsked(s, '2026-12-11')).toBe('2026-12-11');
		expect(nextAsked(s, SUN)).toBe('2026-12-18');
	});

	it('asks biweekly questions every other week, counting from the start', () => {
		// Starts Wed Dec 2; first Monday on or after is Dec 7, then Dec 21.
		const s: Schedule = { cadence: 'biweekly', weekday: 1, startsOn: '2026-12-02' };
		expect(isAskedOn(s, '2026-11-30')).toBe(false);
		expect(isAskedOn(s, '2026-12-07')).toBe(true);
		expect(isAskedOn(s, '2026-12-14')).toBe(false);
		expect(isAskedOn(s, '2026-12-21')).toBe(true);
		expect(latestAsked(s, '2026-12-20')).toBe('2026-12-07');
		expect(nextAsked(s, '2026-12-08')).toBe('2026-12-21');
	});

	it('has nothing to ask before it starts, and starts on its first day', () => {
		const s: Schedule = { cadence: 'weekly', weekday: 3, startsOn: SUN };
		expect(latestAsked(s, SUN)).toBeNull();
		expect(nextAsked(s, '2026-12-01')).toBe('2026-12-16');
	});

	it('describes schedules in words', () => {
		expect(describeSchedule({ cadence: 'daily', weekday: 0 })).toBe('Every day');
		expect(describeSchedule({ cadence: 'weekdays', weekday: 0 })).toBe('Every weekday');
		expect(describeSchedule({ cadence: 'weekly', weekday: 1 })).toBe('Every Monday');
		expect(describeSchedule({ cadence: 'biweekly', weekday: 5 })).toBe('Every other Friday');
	});
});

describe('check-in forms', () => {
	it('parses a valid question', () => {
		expect(
			parseQuestionForm(form({ prompt: ' What shipped? ', cadence: 'weekly', weekday: '5' }))
		).toEqual({ ok: true, data: { prompt: 'What shipped?', cadence: 'weekly', weekday: 5 } });
	});

	it('rejects a question without a prompt, cadence or valid day', () => {
		const result = parseQuestionForm(form({ prompt: '', cadence: 'hourly', weekday: '9' }));
		expect(result.ok).toBe(false);
		if (!result.ok)
			expect(Object.keys(result.errors).sort()).toEqual(['cadence', 'prompt', 'weekday']);
	});

	it('needs an answer body and a real date', () => {
		expect(parseAnswerForm(form({ body: '', askedOn: SUN })).ok).toBe(false);
		expect(parseAnswerForm(form({ body: 'Done', askedOn: '2026-02-30' })).ok).toBe(false);
		expect(parseAnswerForm(form({ body: ' Done ', askedOn: SUN })).ok).toBe(true);
	});
});
