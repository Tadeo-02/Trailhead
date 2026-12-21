import { describe, expect, it } from 'vitest';
import {
	clampPosition,
	describeMove,
	hillHeight,
	hillPlacementOf,
	hillChoices,
	hillPhase,
	hillPoint,
	parseHillPlacement,
	parsePosition,
	placeLabels,
	positionAt
} from './hill';

const g = { left: 0, right: 200, base: 100, top: 0 };

describe('hill placement', () => {
	it('reads only known placements from a form', () => {
		expect(parseHillPlacement('bottom')).toBe('bottom');
		expect(parseHillPlacement('hidden')).toBe('hidden');
		expect(parseHillPlacement('sideways')).toBeNull();
		expect(parseHillPlacement(null)).toBeNull();
	});

	it('offers every placement but the current one', () => {
		expect(hillChoices('top')).toEqual([
			{ value: 'bottom', label: 'Move below tools' },
			{ value: 'hidden', label: 'Hide' }
		]);
		expect(hillChoices('bottom').map((c) => c.label)).toEqual(['Move above tools', 'Hide']);
		expect(hillChoices('hidden').map((c) => c.label)).toEqual([
			'Show above tools',
			'Show below tools'
		]);
	});

	it('treats an unknown saved placement as top', () => {
		expect(hillPlacementOf('bottom')).toBe('bottom');
		expect(hillPlacementOf('weird')).toBe('top');
		expect(hillPlacementOf(null)).toBe('top');
	});
});

describe('hill helpers', () => {
	it('clamps and rounds positions', () => {
		expect(clampPosition(-5)).toBe(0);
		expect(clampPosition(120)).toBe(100);
		expect(clampPosition(42.6)).toBe(43);
		expect(clampPosition(NaN)).toBe(0);
	});

	it('parses form positions', () => {
		expect(parsePosition('37')).toBe(37);
		expect(parsePosition('250')).toBe(100);
		expect(parsePosition('')).toBeUndefined();
		expect(parsePosition('abc')).toBeUndefined();
		expect(parsePosition(null)).toBeUndefined();
	});

	it('is flat at the feet and highest at the top', () => {
		expect(hillHeight(0)).toBeCloseTo(0);
		expect(hillHeight(50)).toBeCloseTo(1);
		expect(hillHeight(100)).toBeCloseTo(0);
		expect(hillHeight(25)).toBeCloseTo(hillHeight(75));
	});

	it('maps positions to points and back', () => {
		expect(hillPoint(g, 50)).toEqual({ x: 100, y: 0 });
		expect(hillPoint(g, 0)).toEqual({ x: 0, y: 100 });
		expect(positionAt(g, 50)).toBe(25);
		expect(positionAt(g, -10)).toBe(0);
		expect(positionAt(g, 999)).toBe(100);
	});

	it('names the phase', () => {
		expect(hillPhase(10)).toBe('figuring');
		expect(hillPhase(50)).toBe('figuring');
		expect(hillPhase(51)).toBe('making');
		expect(hillPhase(100)).toBe('done');
	});

	it('describes moves', () => {
		expect(describeMove(null, 0)).toBe('was put on the hill at 0');
		expect(describeMove(70, null)).toBe('was taken off the hill at 70');
		expect(describeMove(20, 35)).toBe('moved ahead from 20 to 35');
		expect(describeMove(60, 40)).toBe('slid back from 60 to 40 (now figuring it out)');
		expect(describeMove(40, 60)).toBe('moved ahead from 40 to 60 (now making it happen)');
	});

	it('keeps labels of nearby lists from overlapping', () => {
		const box = (x: number, y: number) => ({ x, y, width: 60, anchor: 'middle' as const });
		// Far apart: each label sits right above its dot.
		expect(placeLabels([box(50, 100), box(300, 100)])).toEqual([82, 82]);
		// Side by side at the same height: the second climbs a line.
		expect(placeLabels([box(100, 100), box(120, 100)])).toEqual([82, 64]);
		// The lower dot keeps its spot; the higher one moves up if they'd touch.
		expect(placeLabels([box(120, 90), box(100, 100)])).toEqual([54, 82]);
	});
});
