import { describe, expect, it } from 'vitest';
import {
	barFor,
	dayCenter,
	defaultFrom,
	lineupWindow,
	overlaps,
	parseFrom,
	spanLabel,
	stretches,
	weekLabels,
	weekStart
} from './lineup';

// 2026-12-13 is a Sunday; weeks start on Sunday.
const win = lineupWindow('2026-12-06', 4); // Dec 6 – Jan 2

describe('lineup window', () => {
	it('snaps to week starts and opens on last week', () => {
		expect(weekStart('2026-12-16')).toBe('2026-12-13');
		expect(weekStart('2026-12-13')).toBe('2026-12-13');
		expect(defaultFrom('2026-12-16')).toBe('2026-12-06');
		expect(parseFrom('2026-12-17', '2026-12-13')).toBe('2026-12-13');
		expect(parseFrom('nope', '2026-12-13')).toBe('2026-12-06');
		expect(parseFrom(null, '2026-12-13')).toBe('2026-12-06');
	});

	it('covers whole weeks', () => {
		expect(win).toMatchObject({ from: '2026-12-06', to: '2027-01-02', days: 28 });
		expect(win.weeks).toEqual(['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']);
	});

	it('labels weeks with the month where it changes', () => {
		expect(weekLabels(lineupWindow('2026-11-22', 3))).toEqual([
			{ date: '2026-11-22', day: '22', month: 'Nov 2026' },
			{ date: '2026-11-29', day: '29', month: null },
			{ date: '2026-12-06', day: '6', month: 'Dec' }
		]);
	});
});

describe('bars', () => {
	it('places a span inside the window', () => {
		expect(barFor({ startsOn: '2026-12-13', endsOn: '2026-12-19' }, win)).toEqual({
			left: 25,
			width: 25,
			openStart: false,
			openEnd: false
		});
	});

	it('clips spans at the edges and runs ongoing ones to the end', () => {
		expect(barFor({ startsOn: '2026-11-01', endsOn: '2026-12-12' }, win)).toEqual({
			left: 0,
			width: 25,
			openStart: true,
			openEnd: false
		});
		expect(barFor({ startsOn: '2026-12-27', endsOn: null }, win)).toEqual({
			left: 75,
			width: 25,
			openStart: false,
			openEnd: true
		});
	});

	it('leaves out spans that miss the window', () => {
		expect(barFor({ startsOn: '2027-01-03', endsOn: null }, win)).toBeNull();
		expect(barFor({ startsOn: '2026-11-01', endsOn: '2026-12-05' }, win)).toBeNull();
	});

	it('centers days', () => {
		expect(dayCenter('2026-12-06', win)).toBeCloseTo((0.5 / 28) * 100);
		expect(dayCenter('2027-01-03', win)).toBeNull();
	});
});

describe('overlaps', () => {
	const a = { name: 'A', startsOn: '2026-12-01', endsOn: '2026-12-15' };
	const b = { name: 'B', startsOn: '2026-12-10', endsOn: '2026-12-20' };
	const c = { name: 'C', startsOn: '2026-12-14', endsOn: null };

	it('splits the window by what is running', () => {
		expect(stretches([a, b], win).map((s) => [s.from, s.to, s.items.map((i) => i.name)])).toEqual([
			['2026-12-06', '2026-12-09', ['A']],
			['2026-12-10', '2026-12-15', ['A', 'B']],
			['2026-12-16', '2026-12-20', ['B']]
		]);
	});

	it('keeps only the stretches with two or more', () => {
		expect(overlaps([a, b, c], win).map((s) => [s.from, s.to, s.items.length])).toEqual([
			['2026-12-10', '2026-12-13', 2],
			['2026-12-14', '2026-12-15', 3],
			['2026-12-16', '2026-12-20', 2]
		]);
	});
});

describe('labels', () => {
	it('describes a span', () => {
		const today = '2026-12-13';
		expect(spanLabel({ startsOn: '2026-12-01', endsOn: '2027-01-20' }, today)).toBe(
			'Dec 1 – Jan 20, 2027'
		);
		expect(spanLabel({ startsOn: '2027-01-05', endsOn: '2027-03-01' }, today)).toBe(
			'Jan 5 – Mar 1, 2027'
		);
		expect(spanLabel({ startsOn: '2026-12-01', endsOn: '2026-12-01' }, today)).toBe('Dec 1');
		expect(spanLabel({ startsOn: '2026-12-01', endsOn: null }, today)).toBe('From Dec 1');
	});
});
