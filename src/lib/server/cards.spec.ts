import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { card, project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	addCardComment,
	createCard,
	deleteCardComment,
	getCardDetail,
	projectLabels,
	setCardLinks,
	setLabels,
	updateCardComment,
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

describe('card labels, links and comments', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;
	let triage: string;
	let done: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
		ensureBoard(db, projectId);
		ensureBoard(db, otherProjectId);
		const board = getBoard(db, projectId);
		triage = board.find((c) => c.kind === 'triage')!.id;
		done = board.find((c) => c.kind === 'done')!.id;
	});

	const add = (title: string, storyId: string | null = null) =>
		createCard(db, projectId, triage, { ...blank, title, storyId })!;
	const cardsOf = (label?: string) => getBoard(db, projectId, { label }).flatMap((c) => c.cards);

	it('keeps labels per card and filters the board by one', () => {
		const a = add('Login bug');
		const b = add('Export');
		expect(setLabels(db, projectId, a.id, ['bug', 'needs-info'])).toBe(true);
		setLabels(db, projectId, b.id, ['enhancement']);

		expect(cardsOf().map((c) => [c.title, c.labels])).toEqual([
			['Login bug', ['bug', 'needs-info']],
			['Export', ['enhancement']]
		]);
		expect(cardsOf('bug').map((c) => c.title)).toEqual(['Login bug']);
		// Every column still shows when filtering.
		expect(getBoard(db, projectId, { label: 'nothing' }).map((c) => c.cards.length)).toEqual([
			0, 0, 0
		]);
		expect(projectLabels(db, projectId)).toEqual(['bug', 'enhancement', 'needs-info']);

		setLabels(db, projectId, a.id, []);
		expect(getCardDetail(db, projectId, a.id)!.labels).toEqual([]);
		expect(setLabels(db, otherProjectId, b.id, ['hijack'])).toBe(false);
	});

	it('links a parent and its children', () => {
		const spec = add('Spec', 'S-01');
		const ticket = add('Ticket', 'T-01');
		expect(setCardLinks(db, projectId, ticket.id, { parentId: spec.id })).toBeNull();

		const detail = getCardDetail(db, projectId, ticket.id)!;
		expect(detail.parent?.card.title).toBe('Spec');
		expect(getCardDetail(db, projectId, spec.id)!.children.map((c) => c.card.title)).toEqual([
			'Ticket'
		]);

		expect(setCardLinks(db, projectId, ticket.id, { parentId: null })).toBeNull();
		expect(getCardDetail(db, projectId, ticket.id)!.parent).toBeNull();
	});

	it('refuses a parent that is itself, elsewhere, or makes a loop', () => {
		const a = add('A');
		const b = add('B');
		const elsewhere = createCard(db, otherProjectId, getBoard(db, otherProjectId)[0].id, {
			...blank,
			title: 'Theirs'
		})!;
		expect(setCardLinks(db, projectId, a.id, { parentId: a.id })).toMatch(/own parent/);
		expect(setCardLinks(db, projectId, a.id, { parentId: elsewhere.id })).toMatch(
			/not in this project/
		);
		setCardLinks(db, projectId, b.id, { parentId: a.id });
		expect(setCardLinks(db, projectId, a.id, { parentId: b.id })).toBe(
			'"B" is already part of "A", so it can\'t be its parent.'
		);
		expect(getCardDetail(db, projectId, a.id)!.parent).toBeNull();
	});

	it('marks a card blocked until every blocker is in Done', () => {
		const a = add('A');
		const b = add('B');
		const c = add('C');
		expect(setCardLinks(db, projectId, c.id, { blockerIds: [a.id, b.id, a.id] })).toBeNull();

		const blocked = () => cardsOf().find((x) => x.id === c.id)!;
		expect(blocked().blockedBy.sort()).toEqual([a.id, b.id].sort());
		expect(blocked().blocked).toBe(true);
		expect(getCardDetail(db, projectId, a.id)!.blocking.map((x) => x.card.title)).toEqual(['C']);

		moveCard(db, projectId, a.id, done, 0);
		expect(blocked().blocked).toBe(true);
		moveCard(db, projectId, b.id, done, 0);
		expect(blocked().blocked).toBe(false);
		const detail = getCardDetail(db, projectId, c.id)!;
		expect(detail.blocked).toBe(false);
		expect(detail.blockedBy.map((x) => x.open)).toEqual([false, false]);

		setCardLinks(db, projectId, c.id, { blockerIds: [] });
		expect(blocked().blockedBy).toEqual([]);
	});

	it('refuses blockers that are itself, elsewhere, or make a loop, and writes nothing then', () => {
		const a = add('A');
		const b = add('B');
		const c = add('C');
		setCardLinks(db, projectId, b.id, { blockerIds: [a.id] });
		setCardLinks(db, projectId, c.id, { blockerIds: [b.id] });

		expect(setCardLinks(db, projectId, a.id, { blockerIds: [a.id] })).toMatch(/block itself/);
		expect(setCardLinks(db, projectId, a.id, { parentId: c.id, blockerIds: [c.id] })).toBe(
			'"C" is already blocked by "A", so it can\'t block it.'
		);
		// The parent in the same call was not saved either.
		expect(getCardDetail(db, projectId, a.id)!.parent).toBeNull();
		expect(setCardLinks(db, otherProjectId, a.id, { blockerIds: [] })).toBe('Card not found.');
	});

	it('ignores a parent id whose card is gone (e.g. deleted on another computer)', () => {
		const child = add('Child');
		db.run(sql`pragma foreign_keys = off`);
		db.update(card).set({ parentId: 'gone' }).where(eq(card.id, child.id)).run();
		db.run(sql`pragma foreign_keys = on`);
		expect(cardsOf()[0].parentId).toBeNull();
		expect(getCardDetail(db, projectId, child.id)!.parent).toBeNull();
	});

	it('drops links with a deleted card and keeps its children', () => {
		const parent = add('Parent');
		const child = add('Child');
		const blocker = add('Blocker');
		setCardLinks(db, projectId, child.id, { parentId: parent.id, blockerIds: [blocker.id] });
		setLabels(db, projectId, blocker.id, ['bug']);
		addCardComment(db, projectId, blocker.id, 'Gone soon');

		deleteCard(db, projectId, parent.id);
		deleteCard(db, projectId, blocker.id);
		// Cleared by deleteCard itself, not only the foreign key (db:push leaves it out).
		expect(getCard(db, projectId, child.id)!.card.parentId).toBeNull();
		const detail = getCardDetail(db, projectId, child.id)!;
		expect(detail.parent).toBeNull();
		expect(detail.blockedBy).toEqual([]);
		expect(projectLabels(db, projectId)).toEqual([]);
	});

	it('keeps comments oldest first and only on cards of the project', () => {
		const item = add('Card');
		const first = addCardComment(db, projectId, item.id, 'First', new Date(1000))!;
		addCardComment(db, projectId, item.id, 'Second', new Date(2000));
		expect(addCardComment(db, otherProjectId, item.id, 'Nope')).toBeUndefined();
		expect(getCardDetail(db, projectId, item.id)!.comments.map((c) => c.body)).toEqual([
			'First',
			'Second'
		]);

		expect(updateCardComment(db, otherProjectId, item.id, first.id, 'Hijack')).toBe(false);
		expect(updateCardComment(db, projectId, item.id, first.id, 'First, edited')).toBe(true);
		const edited = getCardDetail(db, projectId, item.id)!.comments[0];
		expect(edited.body).toBe('First, edited');
		expect(edited.updatedAt).not.toBeNull();

		expect(deleteCardComment(db, otherProjectId, item.id, first.id)).toBe(false);
		expect(deleteCardComment(db, projectId, item.id, first.id)).toBe(true);
		expect(getCardDetail(db, projectId, item.id)!.comments.map((c) => c.body)).toEqual(['Second']);
	});
});
