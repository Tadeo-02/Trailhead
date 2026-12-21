import { describe, expect, it } from 'vitest';
import {
	cardLabel,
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
	sortColumns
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
