import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { message, project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	addComment,
	createCategory,
	createMessage,
	deleteCategory,
	deleteComment,
	deleteMessage,
	getCategories,
	getMessage,
	getMessages,
	renameCategory,
	updateComment,
	updateMessage
} from './messages';
import type { Db } from './todos';

describe('message board data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
	});

	it('keeps categories in the order they were added', () => {
		createCategory(db, projectId, 'Pitch');
		createCategory(db, projectId, 'FYI');
		createCategory(db, otherProjectId, 'Elsewhere');
		expect(getCategories(db, projectId).map((c) => c.name)).toEqual(['Pitch', 'FYI']);
	});

	it('creates a message with a category and lists it', () => {
		const pitch = createCategory(db, projectId, 'Pitch');
		const msg = createMessage(db, projectId, {
			title: 'New homepage',
			body: '**Bold** idea',
			categoryId: pitch.id
		});
		const [summary] = getMessages(db, projectId);
		expect(summary.id).toBe(msg.id);
		expect(summary.category?.name).toBe('Pitch');
		expect(summary.commentCount).toBe(0);
	});

	it('drops a category that belongs to another project', () => {
		const foreign = createCategory(db, otherProjectId, 'Theirs');
		const msg = createMessage(db, projectId, { title: 'Hi', body: '', categoryId: foreign.id });
		expect(msg.categoryId).toBeNull();
	});

	it('filters by category and orders by latest activity', () => {
		const fyi = createCategory(db, projectId, 'FYI');
		const older = createMessage(db, projectId, { title: 'Older', body: '', categoryId: fyi.id });
		const newer = createMessage(db, projectId, { title: 'Newer', body: '', categoryId: null });

		// Force distinct creation times, then bump the older one with a comment.
		const t0 = new Date('2026-12-01T10:00:00Z');
		const t1 = new Date('2026-12-02T10:00:00Z');
		const t2 = new Date('2026-12-03T10:00:00Z');
		db.update(message).set({ createdAt: t0 }).where(eq(message.id, older.id)).run();
		db.update(message).set({ createdAt: t1 }).where(eq(message.id, newer.id)).run();
		expect(getMessages(db, projectId).map((m) => m.title)).toEqual(['Newer', 'Older']);

		addComment(db, projectId, older.id, 'Bump', t2);
		const list = getMessages(db, projectId);
		expect(list.map((m) => m.title)).toEqual(['Older', 'Newer']);
		expect(list[0].commentCount).toBe(1);
		expect(list[0].lastActivityAt.toISOString()).toBe(t2.toISOString());

		expect(getMessages(db, projectId, { categoryId: fyi.id }).map((m) => m.title)).toEqual([
			'Older'
		]);
	});

	it('edits and deletes a message with its comments', () => {
		const msg = createMessage(db, projectId, { title: 'Draft', body: 'v1', categoryId: null });
		expect(
			updateMessage(db, projectId, msg.id, { title: 'Final', body: 'v2', categoryId: null })
		).toBe(true);
		const comment = addComment(db, projectId, msg.id, 'Nice')!;
		const found = getMessage(db, projectId, msg.id)!;
		expect(found.title).toBe('Final');
		expect(found.updatedAt).toBeInstanceOf(Date);
		expect(found.comments.map((c) => c.id)).toEqual([comment.id]);

		expect(deleteMessage(db, projectId, msg.id)).toBe(true);
		expect(getMessage(db, projectId, msg.id)).toBeUndefined();
	});

	it('edits and deletes comments', () => {
		const msg = createMessage(db, projectId, { title: 'Hi', body: '', categoryId: null });
		const comment = addComment(db, projectId, msg.id, 'First')!;
		expect(updateComment(db, projectId, msg.id, comment.id, 'Edited')).toBe(true);
		expect(getMessage(db, projectId, msg.id)!.comments[0].body).toBe('Edited');
		expect(deleteComment(db, projectId, msg.id, comment.id)).toBe(true);
		expect(getMessage(db, projectId, msg.id)!.comments).toEqual([]);
	});

	it('keeps messages when their category is deleted', () => {
		const fyi = createCategory(db, projectId, 'FYI');
		expect(renameCategory(db, projectId, fyi.id, 'Heads up')).toBe(true);
		const msg = createMessage(db, projectId, { title: 'Hi', body: '', categoryId: fyi.id });
		expect(deleteCategory(db, projectId, fyi.id)).toBe(true);
		expect(getMessage(db, projectId, msg.id)?.categoryId).toBeNull();
	});

	it('refuses to touch messages, comments and categories of another project', () => {
		const cat = createCategory(db, projectId, 'Mine');
		const msg = createMessage(db, projectId, { title: 'Mine', body: '', categoryId: null });
		const comment = addComment(db, projectId, msg.id, 'Mine')!;

		expect(getMessage(db, otherProjectId, msg.id)).toBeUndefined();
		expect(
			updateMessage(db, otherProjectId, msg.id, { title: 'X', body: '', categoryId: null })
		).toBe(false);
		expect(deleteMessage(db, otherProjectId, msg.id)).toBe(false);
		expect(addComment(db, otherProjectId, msg.id, 'X')).toBeUndefined();
		expect(updateComment(db, otherProjectId, msg.id, comment.id, 'X')).toBe(false);
		expect(deleteComment(db, otherProjectId, msg.id, comment.id)).toBe(false);
		expect(renameCategory(db, otherProjectId, cat.id, 'X')).toBe(false);
		expect(deleteCategory(db, otherProjectId, cat.id)).toBe(false);

		const found = getMessage(db, projectId, msg.id)!;
		expect(found.title).toBe('Mine');
		expect(found.comments[0].body).toBe('Mine');
	});
});
