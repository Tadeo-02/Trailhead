import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	createCard,
	createColumn,
	deleteCard,
	deleteColumn,
	ensureBoard,
	getBoard,
	getCard,
	moveCard,
	placeColumn,
	renameColumn,
	shiftColumn,
	updateCard,
	type Db
} from './cards';

const blank = {
	notes: null,
	dueOn: null,
	storyId: null,
	status: null,
	sideNote: null,
	criteria: null
};

describe('card table data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
		ensureBoard(db, projectId);
	});

	const names = () => getBoard(db, projectId).map((c) => c.name);
	const column = (name: string) => getBoard(db, projectId).find((c) => c.name === name)!;
	const titles = (name: string) => column(name).cards.map((c) => c.title);

	it('starts with Triage, Done and Not now, once', () => {
		ensureBoard(db, projectId);
		expect(names()).toEqual(['Triage', 'Done', 'Not now']);
		expect(getBoard(db, otherProjectId)).toEqual([]);
	});

	it('puts custom columns between Triage and Done, and shifts them', () => {
		const a = createColumn(db, projectId, { name: 'Doing' });
		createColumn(db, projectId, { name: 'Review' });
		expect(names()).toEqual(['Triage', 'Doing', 'Review', 'Done', 'Not now']);

		shiftColumn(db, projectId, a.id, 1);
		expect(names()).toEqual(['Triage', 'Review', 'Doing', 'Done', 'Not now']);
		shiftColumn(db, projectId, a.id, 1); // already last custom column: no change
		expect(names()).toEqual(['Triage', 'Review', 'Doing', 'Done', 'Not now']);

		expect(placeColumn(db, projectId, a.id, 0)).toBe(true);
		expect(names()).toEqual(['Triage', 'Doing', 'Review', 'Done', 'Not now']);
		expect(placeColumn(db, projectId, a.id, 99)).toBe(true);
		expect(names()).toEqual(['Triage', 'Review', 'Doing', 'Done', 'Not now']);
		expect(placeColumn(db, projectId, column('Done').id, 0)).toBe(false);
		shiftColumn(db, projectId, a.id, -1);
		expect(names()).toEqual(['Triage', 'Doing', 'Review', 'Done', 'Not now']);
		shiftColumn(db, projectId, a.id, -1); // already first: no change
		expect(names()).toEqual(['Triage', 'Doing', 'Review', 'Done', 'Not now']);
		expect(shiftColumn(db, projectId, column('Triage').id, 1)).toBe(false);

		expect(renameColumn(db, projectId, a.id, { name: 'In progress' })).toBe(true);
		expect(names()).toContain('In progress');
	});

	it('moves cards within and across columns', () => {
		const triage = column('Triage');
		const doing = createColumn(db, projectId, { name: 'Doing' });
		const [a, b, c] = ['A', 'B', 'C'].map((title) =>
			createCard(db, projectId, triage.id, { ...blank, title })!
		);

		expect(moveCard(db, projectId, c.id, triage.id, 0)).toBe(true);
		expect(titles('Triage')).toEqual(['C', 'A', 'B']);

		moveCard(db, projectId, a.id, doing.id, 0);
		moveCard(db, projectId, b.id, doing.id, 99);
		expect(titles('Triage')).toEqual(['C']);
		expect(titles('Doing')).toEqual(['A', 'B']);

		moveCard(db, projectId, b.id, doing.id, 0);
		expect(titles('Doing')).toEqual(['B', 'A']);
		expect(getCard(db, projectId, a.id)?.column.name).toBe('Doing');
	});

	it('sends the cards of a deleted column to Triage', () => {
		const triage = column('Triage');
		const doing = createColumn(db, projectId, { name: 'Doing' });
		createCard(db, projectId, triage.id, { ...blank, title: 'Old' });
		createCard(db, projectId, doing.id, { ...blank, title: 'One' });
		createCard(db, projectId, doing.id, { ...blank, title: 'Two' });

		expect(deleteColumn(db, projectId, doing.id)).toBe(true);
		expect(names()).toEqual(['Triage', 'Done', 'Not now']);
		expect(titles('Triage')).toEqual(['Old', 'One', 'Two']);
		expect(deleteColumn(db, projectId, triage.id)).toBe(false);
	});

	it('edits and deletes cards', () => {
		const triage = column('Triage');
		const item = createCard(db, projectId, triage.id, { ...blank, title: 'Draft' })!;
		updateCard(db, projectId, item.id, {
			...blank,
			title: 'Final',
			notes: 'Hi',
			dueOn: '2026-12-20',
			storyId: 'HU-01',
			status: 'In review',
			sideNote: 'Ask about tildes',
			criteria: 'Six lives\nOne dash per letter'
		});
		expect(getCard(db, projectId, item.id)?.card).toMatchObject({
			title: 'Final',
			notes: 'Hi',
			dueOn: '2026-12-20',
			storyId: 'HU-01',
			status: 'In review',
			sideNote: 'Ask about tildes',
			criteria: 'Six lives\nOne dash per letter'
		});
		expect(deleteCard(db, projectId, item.id)).toBe(true);
		expect(getCard(db, projectId, item.id)).toBeUndefined();
	});

	it('refuses to touch cards and columns of another project', () => {
		ensureBoard(db, otherProjectId);
		const mine = column('Triage');
		const theirs = getBoard(db, otherProjectId)[0];
		const item = createCard(db, projectId, mine.id, { ...blank, title: 'Mine' })!;

		expect(createCard(db, otherProjectId, mine.id, { ...blank, title: 'Nope' })).toBeUndefined();
		expect(getCard(db, otherProjectId, item.id)).toBeUndefined();
		expect(updateCard(db, otherProjectId, item.id, { ...blank, title: 'Hijack' })).toBe(false);
		expect(moveCard(db, projectId, item.id, theirs.id, 0)).toBe(false);
		expect(moveCard(db, otherProjectId, item.id, theirs.id, 0)).toBe(false);
		expect(renameColumn(db, otherProjectId, mine.id, { name: 'Hijack' })).toBe(false);
		expect(deleteCard(db, otherProjectId, item.id)).toBe(false);
		expect(titles('Triage')).toEqual(['Mine']);
	});
});
