import { describe, expect, it } from 'vitest';
import { moveId, parseCardForm, parseColumnForm, sortColumns } from './cards';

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
			data: { title: 'Ship', notes: null, dueOn: '2026-12-20' }
		});
		expect(parseCardForm(form({ title: '', dueOn: '2026-02-30' }))).toEqual({
			ok: false,
			errors: { title: 'Give the card a title.', dueOn: 'Use a valid date.' }
		});
		expect(parseColumnForm(form({ name: ' ' })).ok).toBe(false);
		expect(parseColumnForm(form({ name: 'Doing' }))).toEqual({ ok: true, data: { name: 'Doing' } });
	});
});
