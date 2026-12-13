import { describe, expect, it } from 'vitest';
import {
	addMonths,
	coversDay,
	formatTime,
	isMonth,
	monthGrid,
	parseEntryForm,
	projectMarks,
	weekdayNames
} from './schedule';

function form(fields: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}

describe('months', () => {
	it('validates and moves months across years', () => {
		expect(isMonth('2026-12')).toBe(true);
		expect(isMonth('2026-13')).toBe(false);
		expect(addMonths('2026-12', 1)).toBe('2027-01');
		expect(addMonths('2026-01', -1)).toBe('2025-12');
	});

	it('lays out full weeks starting on Sunday', () => {
		const weeks = monthGrid('2026-12');
		expect(weeks[0][0]).toBe('2026-11-29');
		expect(weeks.at(-1)!.at(-1)).toBe('2027-01-02');
		expect(weeks.every((w) => w.length === 7)).toBe(true);
		expect(weeks.flat()).toContain('2026-12-31');
		expect(weekdayNames()[0]).toBe('Sun');
	});

	it('fits February 2026 in exactly four weeks', () => {
		expect(monthGrid('2026-02')).toHaveLength(4);
	});
});

describe('entries', () => {
	it('knows which days an entry covers', () => {
		const trip = { startsOn: '2026-12-10', endsOn: '2026-12-12' };
		expect(coversDay(trip, '2026-12-11')).toBe(true);
		expect(coversDay(trip, '2026-12-13')).toBe(false);
		expect(coversDay({ startsOn: '2026-12-10', endsOn: null }, '2026-12-10')).toBe(true);
	});

	it('formats times', () => {
		expect(formatTime('09:00')).toBe('9am');
		expect(formatTime('13:30')).toBe('1:30pm');
		expect(formatTime('00:15')).toBe('12:15am');
	});
});

describe('entry form', () => {
	it('reads a timed event', () => {
		const parsed = parseEntryForm(
			form({
				kind: 'event',
				title: ' Review ',
				startsOn: '2026-12-14',
				startTime: '09:30',
				endTime: '10:30',
				notes: ''
			})
		);
		expect(parsed).toEqual({
			ok: true,
			data: {
				kind: 'event',
				title: 'Review',
				notes: null,
				startsOn: '2026-12-14',
				endsOn: null,
				startTime: '09:30',
				endTime: '10:30'
			}
		});
	});

	it('makes milestones single all-day markers', () => {
		const parsed = parseEntryForm(
			form({
				kind: 'milestone',
				title: 'Beta',
				startsOn: '2026-12-20',
				endsOn: '2026-12-22',
				startTime: '10:00'
			})
		);
		expect(parsed.ok && parsed.data).toMatchObject({
			kind: 'milestone',
			endsOn: null,
			startTime: null,
			endTime: null
		});
	});

	it('rejects bad dates and times', () => {
		const parsed = parseEntryForm(
			form({
				title: '',
				startsOn: '2026-12-14',
				endsOn: '2026-12-13',
				startTime: '10:00',
				endTime: '25:00'
			})
		);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) {
			expect(Object.keys(parsed.errors).sort()).toEqual(['endTime', 'endsOn', 'title']);
		}
	});

	it('wants the end time after the start on a one-day event', () => {
		const parsed = parseEntryForm(
			form({ title: 'x', startsOn: '2026-12-14', startTime: '10:00', endTime: '09:00' })
		);
		expect(!parsed.ok && parsed.errors.endTime).toBe('End after it starts.');
	});

	it('drops an end date equal to the start', () => {
		const parsed = parseEntryForm(
			form({ title: 'x', startsOn: '2026-12-14', endsOn: '2026-12-14' })
		);
		expect(parsed.ok && parsed.data.endsOn).toBeNull();
	});
});

describe('project dates', () => {
	it('marks the start and end, or only the start when ongoing', () => {
		expect(projectMarks({ startsOn: null, endsOn: null })).toEqual([]);
		expect(projectMarks({ startsOn: '2026-12-13', endsOn: '2026-12-18' })).toEqual([
			{ kind: 'start', on: '2026-12-13', label: 'Project starts' },
			{ kind: 'end', on: '2026-12-18', label: 'Project ends' }
		]);
		expect(projectMarks({ startsOn: '2026-12-13', endsOn: null })).toEqual([
			{ kind: 'start', on: '2026-12-13', label: 'Project starts' }
		]);
		expect(projectMarks({ startsOn: '2026-12-13', endsOn: '2026-12-13' })).toEqual([
			{ kind: 'single', on: '2026-12-13', label: 'Project starts and ends' }
		]);
	});
});
