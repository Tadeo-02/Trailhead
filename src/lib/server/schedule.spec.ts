import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import { buildCalendar, escapeText, foldLine } from './ical';
import {
	createEntry,
	deleteEntry,
	getAllEntries,
	getDueTodos,
	getEntriesInRange,
	getEntry,
	getUpcomingEntries,
	updateEntry
} from './schedule';
import { createList, createTodo, setTodoCompleted, type Db } from './todos';
import type { EntryInput } from '#lib/schedule.ts';

const event = (fields: Partial<EntryInput>): EntryInput => ({
	kind: 'event',
	title: 'Thing',
	notes: null,
	startsOn: '2026-12-14',
	endsOn: null,
	startTime: null,
	endTime: null,
	...fields
});

describe('schedule data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
	});

	it('finds entries that overlap a range, all-day first', () => {
		createEntry(db, projectId, event({ title: 'Timed', startTime: '09:00' }));
		createEntry(db, projectId, event({ title: 'All day' }));
		createEntry(
			db,
			projectId,
			event({ title: 'Trip', startsOn: '2026-11-28', endsOn: '2026-12-02' })
		);
		createEntry(db, projectId, event({ title: 'January', startsOn: '2027-01-10' }));
		createEntry(db, otherProjectId, event({ title: 'Elsewhere' }));

		const titles = getEntriesInRange(db, projectId, '2026-12-01', '2026-12-31').map((e) => e.title);
		expect(titles).toEqual(['Trip', 'All day', 'Timed']);
	});

	it('lists upcoming entries, including ones still running', () => {
		createEntry(db, projectId, event({ title: 'Past', startsOn: '2026-12-01' }));
		createEntry(
			db,
			projectId,
			event({ title: 'Running', startsOn: '2026-12-10', endsOn: '2026-12-20' })
		);
		createEntry(db, projectId, event({ title: 'Next', startsOn: '2026-12-15' }));
		expect(getUpcomingEntries(db, projectId, '2026-12-13').map((e) => e.title)).toEqual([
			'Running',
			'Next'
		]);
	});

	it('only updates and deletes entries of the same project', () => {
		const entry = createEntry(db, projectId, event({}));
		expect(getEntry(db, otherProjectId, entry.id)).toBeUndefined();
		expect(updateEntry(db, otherProjectId, entry.id, event({ title: 'Nope' }))).toBe(false);
		expect(deleteEntry(db, otherProjectId, entry.id)).toBe(false);

		expect(updateEntry(db, projectId, entry.id, event({ title: 'Renamed' }))).toBe(true);
		expect(getEntry(db, projectId, entry.id)?.title).toBe('Renamed');
		expect(deleteEntry(db, projectId, entry.id)).toBe(true);
		expect(getAllEntries(db, projectId)).toEqual([]);
	});

	it('shows to-do due dates, done or not, for the project only', () => {
		const list = createList(db, projectId, { name: 'Launch', description: null });
		const other = createList(db, otherProjectId, { name: 'Beds', description: null });
		createTodo(db, projectId, list.id, { title: 'No date', notes: null, dueOn: null });
		const a = createTodo(db, projectId, list.id, {
			title: 'Ship',
			notes: null,
			dueOn: '2026-12-14'
		})!;
		createTodo(db, projectId, list.id, { title: 'Later', notes: null, dueOn: '2027-02-01' });
		createTodo(db, otherProjectId, other.id, { title: 'Plant', notes: null, dueOn: '2026-12-14' });
		setTodoCompleted(db, projectId, a.id, true);

		const inDecember = getDueTodos(db, projectId, { from: '2026-12-01', to: '2026-12-31' });
		expect(inDecember).toMatchObject([{ title: 'Ship', done: true, listName: 'Launch' }]);
		expect(getDueTodos(db, projectId).map((t) => t.title)).toEqual(['Ship', 'Later']);
	});
});

describe('iCal feed', () => {
	it('escapes text and folds long lines on character boundaries', () => {
		expect(escapeText('a, b; c\\d\nnext')).toBe('a\\, b\\; c\\\\d\\nnext');
		const folded = foldLine(`SUMMARY:${'é'.repeat(60)}`);
		const lines = folded.split('\r\n');
		expect(lines.length).toBeGreaterThan(1);
		for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
		expect(lines.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(`SUMMARY:${'é'.repeat(60)}`);
	});

	it('writes events, milestones and to-dos', () => {
		const now = new Date('2026-12-13T12:00:00Z');
		const base = { projectId: 'p1', notes: null, createdAt: now, updatedAt: now };
		const ics = buildCalendar({
			projectId: 'p1',
			projectName: 'Website, v2',
			projectStartsOn: '2026-12-01',
			projectEndsOn: '2026-12-18',
			origin: 'http://localhost:3000',
			now,
			entries: [
				{ ...base, ...event({ title: 'Review', startTime: '09:30', endTime: '10:00' }), id: 'e1' },
				{
					...base,
					...event({ kind: 'milestone', title: 'Beta', startsOn: '2026-12-20' }),
					id: 'e2'
				},
				{
					...base,
					...event({ title: 'Trip', startsOn: '2026-12-28', endsOn: '2026-12-31' }),
					id: 'e3'
				}
			],
			todos: [
				{
					id: 't1',
					title: 'Ship',
					dueOn: '2026-12-15',
					done: false,
					listId: 'l1',
					listName: 'Launch'
				}
			]
		});

		expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
		expect(ics).toContain('X-WR-CALNAME:Website\\, v2 · Trailhead');
		expect(ics).toContain('DTSTART:20261214T093000\r\nDTEND:20261214T100000');
		expect(ics).toContain('SUMMARY:Milestone: Beta');
		expect(ics).toContain('DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221');
		expect(ics).toContain('DTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20270101');
		expect(ics).toContain('UID:todo-t1@trailhead');
		expect(ics).toContain(
			'UID:project-p1-start@trailhead\r\nDTSTAMP:20261213T120000Z\r\nSUMMARY:Project starts: Website\\, v2\r\nDTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202'
		);
		expect(ics).toContain('SUMMARY:Project ends: Website\\, v2\r\nDTSTART;VALUE=DATE:20261218');
		expect(ics).toContain('SUMMARY:Due: Ship');
		expect(ics).toContain('URL:http://localhost:3000/projects/p1/schedule/e1');
		expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(6);
	});
});
