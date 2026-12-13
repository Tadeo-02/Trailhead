import { describe, expect, it } from 'vitest';
import { addDays, dueStatus, formatDue, isIsoDate, parseListForm, parseTodoForm } from './todos';

function form(fields: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}

describe('dates', () => {
	it('validates real calendar dates only', () => {
		expect(isIsoDate('2026-12-13')).toBe(true);
		expect(isIsoDate('2026-02-30')).toBe(false);
		expect(isIsoDate('13/12/2026')).toBe(false);
	});

	it('adds days across month and year ends', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
	});

	it('classifies due dates', () => {
		const today = '2026-12-13';
		expect(dueStatus('2026-12-12', today)).toBe('overdue');
		expect(dueStatus('2026-12-13', today)).toBe('today');
		expect(dueStatus('2026-12-20', today)).toBe('soon');
		expect(dueStatus('2026-12-21', today)).toBe('later');
	});

	it('formats due dates relative to today', () => {
		const today = '2026-12-13';
		expect(formatDue('2026-12-13', today)).toBe('Today');
		expect(formatDue('2026-12-14', today)).toBe('Tomorrow');
		expect(formatDue('2026-12-16', today)).toBe('Wed, Dec 16');
		expect(formatDue('2027-01-05', today)).toBe('Tue, Jan 5, 2027');
	});
});

describe('form parsing', () => {
	it('trims fields and turns blanks into null', () => {
		const result = parseTodoForm(form({ title: '  Call Ana ', notes: ' ', dueOn: '' }));
		expect(result).toEqual({
			ok: true,
			data: { title: 'Call Ana', notes: null, dueOn: null }
		});
	});

	it('reports a missing title and a bad date', () => {
		const result = parseTodoForm(form({ title: '', dueOn: '2026-13-01' }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['dueOn', 'title']);
	});

	it('requires a list name', () => {
		expect(parseListForm(form({ name: '  ' })).ok).toBe(false);
		expect(parseListForm(form({ name: 'Launch' }))).toEqual({
			ok: true,
			data: { name: 'Launch', description: null }
		});
	});
});
