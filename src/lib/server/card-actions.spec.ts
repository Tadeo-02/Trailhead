import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	addCommentAction,
	addBlockerAction,
	boardPage,
	cardPage,
	deleteCommentAction,
	moveCardAction,
	removeBlockerAction,
	setParentAction,
	updateCardAction,
	updateCommentAction
} from './card-actions';
import { createCard, getBoard, getCardDetail, setLabels, type Db } from './cards';

const blank = {
	notes: null,
	dueOn: null,
	storyId: null,
	status: null,
	sideNote: null,
	criteria: null
};

function form(values: Record<string, string>): FormData {
	const f = new FormData();
	for (const [key, value] of Object.entries(values)) f.set(key, value);
	return f;
}

describe('card table actions', () => {
	let db: Db;
	let projectId: string;
	let triage: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		triage = boardPage(db, projectId, new URL('http://x/')).columns[0].id;
	});

	const add = (title: string) => createCard(db, projectId, triage, { ...blank, title })!;
	const titles = () => getBoard(db, projectId)[0].cards.map((c) => c.title);

	it('loads the board, filtered by the label in the address', () => {
		const a = add('A');
		add('B');
		setLabels(db, projectId, a.id, ['bug']);

		const all = boardPage(db, projectId, new URL('http://x/'));
		expect(all.label).toBeNull();
		expect(all.labels).toEqual(['bug']);
		expect(all.columns[0].cards).toHaveLength(2);

		const bugs = boardPage(db, projectId, new URL('http://x/?label=%20Bug'));
		expect(bugs.label).toBe('bug');
		expect(bugs.columns[0].cards.map((c) => c.title)).toEqual(['A']);
	});

	it('moves a dropped card, counting the place among the shown cards when filtered', () => {
		const [a, b, c] = ['A', 'B', 'C'].map(add);
		setLabels(db, projectId, a.id, ['bug']);
		setLabels(db, projectId, c.id, ['bug']);

		// Filtered to "bug" the column shows A, C: dropping C at 0 puts it before A.
		const move = (cardId: string, index: string, label = '') =>
			moveCardAction(db, projectId, form({ cardId, columnId: triage, index, label }));
		expect(move(c.id, '0', 'bug')).toEqual({ moveCard: 'ok' });
		expect(titles()).toEqual(['C', 'A', 'B']);
		// Unfiltered, the place is the whole column's.
		move(b.id, '0');
		expect(titles()).toEqual(['B', 'C', 'A']);

		expect(move(a.id, '-1')).toMatchObject({ status: 400 });
		expect(() => move('missing', '0')).toThrow();
	});

	it('loads a card page with the cards it can link to', () => {
		const a = add('A');
		add('B');
		const page = cardPage(db, projectId, a.id);
		expect(page.card.title).toBe('A');
		expect(page.columns.map((c) => c.name)).toEqual(['Triage', 'Done', 'Not now']);
		expect(page.others.map((o) => o.label)).toEqual(['B']);
		expect(() => cardPage(db, projectId, 'missing')).toThrow();
	});

	it('saves the card form with its labels, or says what is wrong', () => {
		const a = add('A');
		expect(updateCardAction(db, projectId, a.id, form({ title: 'A2', labels: 'Bug, ui' }))).toEqual(
			{ update: { saved: true } }
		);
		const detail = getCardDetail(db, projectId, a.id)!;
		expect(detail.card.title).toBe('A2');
		expect(detail.labels).toEqual(['bug', 'ui']);

		const bad = updateCardAction(
			db,
			projectId,
			a.id,
			form({ title: '', labels: 'x'.repeat(41) })
		) as { status: number; data: { update: { errors: Record<string, string> } } };
		expect(bad.status).toBe(400);
		expect(Object.keys(bad.data.update.errors).sort()).toEqual(['labels', 'title']);
		expect(() => updateCardAction(db, projectId, 'missing', form({ title: 'X' }))).toThrow();
	});

	it('sets the parent and adds and removes blockers', () => {
		const a = add('A');
		const b = add('B');

		expect(setParentAction(db, projectId, a.id, form({ parentId: b.id }))).toEqual({
			links: { saved: true }
		});
		expect(getCardDetail(db, projectId, a.id)!.parent?.card.id).toBe(b.id);
		setParentAction(db, projectId, a.id, form({ parentId: '' }));
		expect(getCardDetail(db, projectId, a.id)!.parent).toBeNull();

		addBlockerAction(db, projectId, a.id, form({ blockerId: b.id }));
		expect(getCardDetail(db, projectId, a.id)!.blockedBy.map((x) => x.card.id)).toEqual([b.id]);
		// B can't now be blocked by A: that would loop.
		expect(addBlockerAction(db, projectId, b.id, form({ blockerId: a.id }))).toMatchObject({
			status: 400,
			data: { links: { error: '"A" is already blocked by "B", so it can\'t block it.' } }
		});
		expect(addBlockerAction(db, projectId, a.id, form({}))).toMatchObject({ status: 400 });

		removeBlockerAction(db, projectId, a.id, form({ blockerId: b.id }));
		expect(getCardDetail(db, projectId, a.id)!.blockedBy).toEqual([]);
		expect(() => removeBlockerAction(db, projectId, 'missing', form({}))).toThrow();
	});

	it('adds, edits and deletes comments', () => {
		const a = add('A');
		const added = addCommentAction(db, projectId, a.id, form({ body: 'Hello' })) as {
			addComment: { added: string };
		};
		const id = added.addComment.added;
		expect(addCommentAction(db, projectId, a.id, form({ body: ' ' }))).toMatchObject({
			status: 400
		});
		expect(() => addCommentAction(db, projectId, 'missing', form({ body: 'x' }))).toThrow();

		expect(updateCommentAction(db, projectId, a.id, form({ commentId: id, body: 'Hi' }))).toEqual({
			updateComment: { id, saved: true }
		});
		expect(getCardDetail(db, projectId, a.id)!.comments[0].body).toBe('Hi');
		expect(
			updateCommentAction(db, projectId, a.id, form({ commentId: id, body: '' }))
		).toMatchObject({ status: 400 });
		expect(() =>
			updateCommentAction(db, projectId, a.id, form({ commentId: 'missing', body: 'x' }))
		).toThrow();

		expect(deleteCommentAction(db, projectId, a.id, form({ commentId: id }))).toEqual({
			deleteComment: { deleted: true }
		});
		expect(getCardDetail(db, projectId, a.id)!.comments).toEqual([]);
		expect(() => deleteCommentAction(db, projectId, a.id, form({ commentId: id }))).toThrow();
	});
});
