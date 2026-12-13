import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	createList,
	createTodo,
	deleteList,
	getListsWithTodos,
	getTodo,
	getUpcomingTodos,
	setTodoCompleted,
	updateTodo,
	type Db
} from './todos';

const blank = { notes: null, dueOn: null };

describe('to-dos data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
	});

	it('creates lists and to-dos in order', () => {
		const a = createList(db, projectId, { name: 'Launch', description: null });
		const b = createList(db, projectId, { name: 'Later', description: null });
		expect([a.position, b.position]).toEqual([0, 1]);

		createTodo(db, projectId, a.id, { ...blank, title: 'First' });
		createTodo(db, projectId, a.id, { ...blank, title: 'Second' });

		const lists = getListsWithTodos(db, projectId);
		expect(lists.map((l) => l.name)).toEqual(['Launch', 'Later']);
		expect(lists[0].open.map((t) => t.title)).toEqual(['First', 'Second']);
		expect(lists[1].open).toEqual([]);
	});

	it('refuses to touch lists and to-dos of another project', () => {
		const list = createList(db, projectId, { name: 'Launch', description: null });
		expect(createTodo(db, otherProjectId, list.id, { ...blank, title: 'Nope' })).toBeUndefined();

		const item = createTodo(db, projectId, list.id, { ...blank, title: 'Mine' })!;
		expect(getTodo(db, otherProjectId, item.id)).toBeUndefined();
		expect(updateTodo(db, otherProjectId, item.id, { ...blank, title: 'Hijack' })).toBe(false);
		expect(setTodoCompleted(db, otherProjectId, item.id, true)).toBe(false);
		expect(deleteList(db, otherProjectId, list.id)).toBe(false);
		expect(getTodo(db, projectId, item.id)?.todo.title).toBe('Mine');
	});

	it('completes and reopens a to-do', () => {
		const list = createList(db, projectId, { name: 'Launch', description: null });
		const item = createTodo(db, projectId, list.id, { ...blank, title: 'Ship it' })!;

		setTodoCompleted(db, projectId, item.id, true, new Date('2026-12-13T10:00:00Z'));
		let [only] = getListsWithTodos(db, projectId);
		expect(only.open).toEqual([]);
		expect(only.completed.map((t) => t.title)).toEqual(['Ship it']);

		setTodoCompleted(db, projectId, item.id, false);
		[only] = getListsWithTodos(db, projectId);
		expect(only.open.map((t) => t.title)).toEqual(['Ship it']);
	});

	it('deleting a list removes its to-dos', () => {
		const list = createList(db, projectId, { name: 'Launch', description: null });
		const item = createTodo(db, projectId, list.id, { ...blank, title: 'Gone' })!;
		expect(deleteList(db, projectId, list.id)).toBe(true);
		expect(getTodo(db, projectId, item.id)).toBeUndefined();
	});

	it('lists upcoming open to-dos across projects, soonest first', () => {
		const web = createList(db, projectId, { name: 'Launch', description: null });
		const garden = createList(db, otherProjectId, { name: 'Spring', description: null });
		createTodo(db, projectId, web.id, { ...blank, title: 'Overdue', dueOn: '2026-12-10' });
		createTodo(db, otherProjectId, garden.id, { ...blank, title: 'Soon', dueOn: '2026-12-15' });
		createTodo(db, projectId, web.id, { ...blank, title: 'Far off', dueOn: '2027-03-01' });
		createTodo(db, projectId, web.id, { ...blank, title: 'No date' });
		const done = createTodo(db, projectId, web.id, {
			...blank,
			title: 'Done',
			dueOn: '2026-12-12'
		})!;
		setTodoCompleted(db, projectId, done.id, true);

		const upcoming = getUpcomingTodos(db, { until: '2026-12-20' });
		expect(upcoming.map((t) => [t.title, t.projectName])).toEqual([
			['Overdue', 'Website'],
			['Soon', 'Garden']
		]);
	});
});
