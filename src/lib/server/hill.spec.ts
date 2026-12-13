import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	MERGE_WINDOW_MS,
	addToHill,
	getHill,
	getHillHistory,
	moveOnHill,
	removeFromHill
} from './hill';
import { createList, createTodo, deleteList, setTodoCompleted, type Db } from './todos';

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 13, 10, minutes));

describe('hill charts data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;
	let launch: string;
	let later: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
		launch = createList(db, projectId, { name: 'Launch', description: null }).id;
		later = createList(db, projectId, { name: 'Later', description: null }).id;
	});

	it('starts with every list off the hill', () => {
		expect(getHill(db, projectId)).toEqual({
			lists: [],
			available: [
				{ id: launch, name: 'Launch' },
				{ id: later, name: 'Later' }
			]
		});
	});

	it('puts a list on the hill with its to-do counts', () => {
		const a = createTodo(db, projectId, launch, { title: 'A', notes: null, dueOn: null })!;
		createTodo(db, projectId, launch, { title: 'B', notes: null, dueOn: null });
		setTodoCompleted(db, projectId, a.id, true);

		expect(addToHill(db, projectId, launch, 10, at(0))).toBe(true);
		expect(addToHill(db, projectId, launch, 20, at(1))).toBe(false);

		const hill = getHill(db, projectId);
		expect(hill.lists).toMatchObject([
			{ listId: launch, name: 'Launch', position: 10, done: 1, total: 2 }
		]);
		expect(hill.available.map((l) => l.id)).toEqual([later]);
		expect(getHillHistory(db, projectId)).toMatchObject([{ listId: launch, from: null, to: 10 }]);
	});

	it('records moves, merging quick ones', () => {
		addToHill(db, projectId, launch, 0, at(0));
		moveOnHill(db, projectId, launch, 30, at(10));
		// A nudge right after merges into the same move.
		moveOnHill(db, projectId, launch, 35, new Date(at(10).getTime() + MERGE_WINDOW_MS - 1));
		// Much later is a new move.
		moveOnHill(db, projectId, launch, 60, at(30));

		expect(getHill(db, projectId).lists[0].position).toBe(60);
		expect(getHillHistory(db, projectId).map((m) => [m.from, m.to])).toEqual([
			[35, 60],
			[0, 35],
			[null, 0]
		]);
	});

	it('drops a merged move that ends where it began', () => {
		addToHill(db, projectId, launch, 20, at(0));
		moveOnHill(db, projectId, launch, 40, at(10));
		moveOnHill(db, projectId, launch, 20, at(11));
		expect(getHillHistory(db, projectId).map((m) => [m.from, m.to])).toEqual([[null, 20]]);
	});

	it('ignores a move to the same spot and clamps out-of-range ones', () => {
		addToHill(db, projectId, launch, 20, at(0));
		expect(moveOnHill(db, projectId, launch, 20, at(10))).toBe(true);
		moveOnHill(db, projectId, launch, 140, at(20));
		expect(getHill(db, projectId).lists[0].position).toBe(100);
		expect(getHillHistory(db, projectId)).toHaveLength(2);
	});

	it('takes a list off the hill and keeps its history', () => {
		addToHill(db, projectId, launch, 20, at(0));
		expect(removeFromHill(db, projectId, launch, at(5))).toBe(true);
		expect(removeFromHill(db, projectId, launch, at(6))).toBe(false);
		expect(moveOnHill(db, projectId, launch, 50, at(7))).toBe(false);
		expect(getHill(db, projectId).lists).toEqual([]);
		expect(getHillHistory(db, projectId).map((m) => [m.from, m.to])).toEqual([
			[20, null],
			[null, 20]
		]);
	});

	it('refuses lists of another project', () => {
		expect(addToHill(db, otherProjectId, launch)).toBe(false);
		addToHill(db, projectId, launch, 20, at(0));
		expect(moveOnHill(db, otherProjectId, launch, 80)).toBe(false);
		expect(removeFromHill(db, otherProjectId, launch)).toBe(false);
		expect(getHillHistory(db, otherProjectId)).toEqual([]);
	});

	it('forgets the hill when a list is deleted', () => {
		addToHill(db, projectId, launch, 20, at(0));
		deleteList(db, projectId, launch);
		expect(getHill(db, projectId).lists).toEqual([]);
		expect(getHillHistory(db, projectId)).toEqual([]);
	});
});
