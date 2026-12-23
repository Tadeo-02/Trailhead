import { describe, expect, it } from 'vitest';
import {
	boardSections,
	cardLabel,
	DROP_AT_BOTTOM,
	dropRequest,
	dropMark,
	criteriaList,
	criteriaText,
	criterionLabel,
	findLoop,
	fullIndex,
	labelKey,
	moveId,
	parseLabels,
	parseLabelsForm,
	parseCardForm,
	parseColumnForm,
	sortColumns,
	wrapDropAt
} from './cards';

function form(values: Record<string, string>) {
	const data = new FormData();
	for (const [k, v] of Object.entries(values)) data.set(k, v);
	return data;
}

describe('card helpers', () => {
	it('orders columns Triage, custom, Done, Not now', () => {
		const sorted = sortColumns([
			{ kind: 'not_now', position: 0 },
			{ kind: 'custom', position: 1 },
			{ kind: 'done', position: 0 },
			{ kind: 'custom', position: 0 },
			{ kind: 'triage', position: 0 }
		]);
		expect(sorted.map((c) => `${c.kind}${c.position}`)).toEqual([
			'triage0',
			'custom0',
			'custom1',
			'done0',
			'not_now0'
		]);
	});

	it('moves ids within and across columns', () => {
		expect(moveId({ a: ['1', '2', '3'] }, '3', 'a', 0)).toEqual({ a: ['3', '1', '2'] });
		expect(moveId({ a: ['1', '2'], b: ['9'] }, '1', 'b', 5)).toEqual({ a: ['2'], b: ['9', '1'] });
		expect(moveId({ a: ['1'] }, '1', 'b', 0)).toEqual({ a: [], b: ['1'] });
	});

	it('validates card and column forms', () => {
		expect(parseCardForm(form({ title: '  Ship  ', dueOn: '2026-12-20' }))).toEqual({
			ok: true,
			data: {
				title: 'Ship',
				notes: null,
				dueOn: '2026-12-20',
				storyId: null,
				status: null,
				sideNote: null,
				criteria: null
			}
		});
		expect(
			parseCardForm(
				form({
					title: 'Iniciar partida',
					storyId: ' HU-01 ',
					status: 'Listo',
					sideNote: 'Ver Notes.md',
					criteria: 'AC-1: se ve un guion por letra\n\n- AC-2: se ven 6 vidas\n'
				})
			)
		).toMatchObject({
			ok: true,
			data: {
				storyId: 'HU-01',
				status: 'Listo',
				sideNote: 'Ver Notes.md',
				criteria: 'se ve un guion por letra\nse ven 6 vidas'
			}
		});
		expect(
			parseCardForm(form({ title: 'x', storyId: 'H'.repeat(21), status: 's'.repeat(201) }))
		).toEqual({
			ok: false,
			errors: {
				storyId: 'Keep the story id under 20 characters.',
				status: 'Keep the status under 200 characters.'
			}
		});
		expect(parseCardForm(form({ title: '', dueOn: '2026-02-30' }))).toEqual({
			ok: false,
			errors: { title: 'Give the card a title.', dueOn: 'Use a valid date.' }
		});
		expect(parseColumnForm(form({ name: ' ' })).ok).toBe(false);
		expect(parseColumnForm(form({ name: 'Doing' }))).toEqual({ ok: true, data: { name: 'Doing' } });
	});

	it('keeps acceptance criteria as a numbered list', () => {
		expect(criteriaList(null)).toEqual([]);
		expect(criteriaList('* [x] AC 3) one\r\n  \n• two\nAC-10. three')).toEqual([
			'one',
			'two',
			'three'
		]);
		expect(criteriaText(['AC-1: a', ' ', 'b'])).toBe('a\nb');
		expect(criteriaText([])).toBeNull();
		expect(criteriaText(null)).toBeNull();
		expect(criterionLabel(0)).toBe('AC-1');
		expect(cardLabel({ title: 'Iniciar partida', storyId: 'HU-01' })).toBe(
			'HU-01 · Iniciar partida'
		);
		expect(cardLabel({ title: 'Fix login', storyId: null })).toBe('Fix login');
	});
});

describe('labels', () => {
	it('trims, lowercases and dedupes labels, dropping blanks', () => {
		expect(parseLabels([' Bug ', 'bug', '', 'Needs-Info'])).toEqual({
			ok: true,
			data: { labels: ['bug', 'needs-info'] }
		});
	});

	it('refuses commas and long labels', () => {
		expect(parseLabels(['a,b']).ok).toBe(false);
		expect(parseLabels(['x'.repeat(41)]).ok).toBe(false);
		expect(parseLabels(['x'.repeat(40)]).ok).toBe(true);
	});

	it('reads the form field as labels separated by commas', () => {
		const form = new FormData();
		form.set('labels', 'bug, Ready-for-agent ,,');
		expect(parseLabelsForm(form)).toEqual({
			ok: true,
			data: { labels: ['bug', 'ready-for-agent'] }
		});
		expect(parseLabelsForm(new FormData())).toEqual({ ok: true, data: { labels: [] } });
	});

	it('cleans a label filter', () => {
		expect(labelKey(' Bug ')).toBe('bug');
		expect(labelKey('  ')).toBeNull();
		expect(labelKey(null)).toBeNull();
	});
});

describe('findLoop', () => {
	const links = new Map([
		['b', ['a']],
		['c', ['b']]
	]);

	it('finds a link that leads back to the card', () => {
		expect(findLoop(links, 'a', ['c'])).toBe('c');
		expect(findLoop(links, 'a', ['x', 'b'])).toBe('b');
		expect(findLoop(links, 'a', ['a'])).toBe('a');
	});

	it('allows links that lead elsewhere', () => {
		expect(findLoop(links, 'c', ['a', 'b'])).toBeNull();
		expect(
			findLoop(
				new Map([
					['x', ['y']],
					['y', ['x']]
				]),
				'a',
				['x']
			)
		).toBeNull();
	});
});

describe('fullIndex', () => {
	const all = ['a', 'b', 'c', 'd', 'e'];

	it('drops before the shown card it landed on', () => {
		expect(fullIndex(all, ['b', 'd'], 0)).toBe(1);
		expect(fullIndex(all, ['b', 'd'], 1)).toBe(3);
	});

	it('drops after the last shown card, or at the end of an empty view', () => {
		expect(fullIndex(all, ['b', 'd'], 2)).toBe(4);
		expect(fullIndex(all, [], 0)).toBe(5);
	});
});

describe('wrapDropAt', () => {
	// Triage as it wraps: three cards 100 wide with a 10 gap on a first row, two on a second.
	const box = (col: number, row: number, height = 50) => ({
		left: col * 110,
		right: col * 110 + 100,
		top: row * 70,
		bottom: row * 70 + height
	});
	const boxes = [box(0, 0), box(1, 0, 60), box(2, 0), box(0, 1), box(1, 1)];

	it('lands at the start of an empty Triage', () => {
		expect(wrapDropAt([], 300, 300)).toEqual({ index: 0, lineAfter: false });
	});

	it('lands before the card whose left half the pointer is over', () => {
		expect(wrapDropAt(boxes, 20, 10)).toEqual({ index: 0, lineAfter: false });
		expect(wrapDropAt(boxes, 120, 10)).toEqual({ index: 1, lineAfter: false });
		expect(wrapDropAt(boxes, 120, 90)).toEqual({ index: 4, lineAfter: false });
	});

	it('lands after a card when the pointer is over its right half', () => {
		expect(wrapDropAt(boxes, 80, 10)).toEqual({ index: 1, lineAfter: false });
		expect(wrapDropAt(boxes, 190, 90)).toEqual({ index: 5, lineAfter: true });
	});

	it("counts a pointer right on a card's middle as after it", () => {
		expect(wrapDropAt(boxes, 50, 10)).toEqual({ index: 1, lineAfter: false });
	});

	it('lands at the end of a row, not the start of the next, past its last card', () => {
		expect(wrapDropAt(boxes, 400, 10)).toEqual({ index: 3, lineAfter: true });
		expect(wrapDropAt(boxes, 400, 90)).toEqual({ index: 5, lineAfter: true });
	});

	it('lands at the very start when the pointer is above the first row, as over the header', () => {
		expect(wrapDropAt(boxes, 400, -40)).toEqual({ index: 0, lineAfter: false });
		expect(wrapDropAt(boxes, 190, -1)).toEqual({ index: 0, lineAfter: false });
	});

	it('picks the row by height, counting the gap between rows with the row below', () => {
		// y 65 is below the first row's tallest card (60) but above the second row (70).
		expect(wrapDropAt(boxes, 20, 65)).toEqual({ index: 3, lineAfter: false });
		// Above all cards: the first row. Below all cards: the last row.
		expect(wrapDropAt(boxes, 20, -40)).toEqual({ index: 0, lineAfter: false });
		expect(wrapDropAt(boxes, 20, 900)).toEqual({ index: 3, lineAfter: false });
	});

	it('works for cards in a single row', () => {
		expect(wrapDropAt([box(0, 0), box(1, 0)], 500, 900)).toEqual({ index: 2, lineAfter: true });
	});
});

describe('dropMark', () => {
	const ids = ['a', 'b', 'c'];

	it('draws the line before the card the drop lands on', () => {
		expect(dropMark(ids, { index: 0, lineAfter: false })).toEqual({ id: 'a', side: 'before' });
		expect(dropMark(ids, { index: 2, lineAfter: false })).toEqual({ id: 'c', side: 'before' });
	});

	it('draws the line after the card before it at the end of a row or of the list', () => {
		expect(dropMark(ids, { index: 2, lineAfter: true })).toEqual({ id: 'b', side: 'after' });
		expect(dropMark(ids, { index: 3, lineAfter: false })).toEqual({ id: 'c', side: 'after' });
		expect(dropMark(ids, { index: 9, lineAfter: true })).toEqual({ id: 'c', side: 'after' });
	});

	it('draws no line in an empty list', () => {
		expect(dropMark([], { index: 0, lineAfter: false })).toBeNull();
	});
});

describe('boardSections', () => {
	const col = (kind: string, id: string) => ({ kind, id });

	it('splits the board into Triage, the custom columns in order, and the strips Done then Not now', () => {
		const sections = boardSections([
			col('triage', 't'),
			col('custom', 'c1'),
			col('custom', 'c2'),
			col('done', 'd'),
			col('not_now', 'n')
		]);
		expect(sections.triage?.id).toBe('t');
		expect(sections.customColumns.map((c) => c.id)).toEqual(['c1', 'c2']);
		expect(sections.strips.map((c) => c.id)).toEqual(['d', 'n']);
	});

	it('puts Done before Not now whatever order they come in', () => {
		const sections = boardSections([col('not_now', 'n'), col('done', 'd'), col('triage', 't')]);
		expect(sections.strips.map((c) => c.kind)).toEqual(['done', 'not_now']);
		expect(sections.customColumns).toEqual([]);
	});

	it('copes with a board that has no columns yet', () => {
		expect(boardSections([])).toEqual({ triage: undefined, customColumns: [], strips: [] });
	});
});

describe('dropRequest', () => {
	it('sends the place shown and the label filter for an open column', () => {
		expect(dropRequest(false, 2, 'bug')).toEqual({ index: 2, label: 'bug' });
		expect(dropRequest(false, 0, null)).toEqual({ index: 0, label: null });
	});

	it('sends a folded strip drop to the bottom of the whole column, without the label filter', () => {
		expect(dropRequest(true, 2, 'bug')).toEqual({ index: DROP_AT_BOTTOM, label: null });
	});

	it('lands a bottom drop after every card in the column', () => {
		const { index } = dropRequest(true, 0, null);
		expect(moveId({ d: ['1', '2'], t: ['x'] }, 'x', 'd', index)).toEqual({
			t: [],
			d: ['1', '2', 'x']
		});
	});
});
