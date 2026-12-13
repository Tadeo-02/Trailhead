import { and, asc, count, eq, max, sql } from 'drizzle-orm';
import {
	message,
	messageCategory,
	messageComment,
	type Message,
	type MessageCategory,
	type MessageComment
} from './db/schema';
import type { Db } from './todos';
import type { MessageInput } from '#lib/messages.ts';

export interface MessageSummary extends Message {
	category: MessageCategory | null;
	commentCount: number;
	lastActivityAt: Date;
}

// ---- Categories ----

export function getCategories(db: Db, projectId: string): MessageCategory[] {
	return db
		.select()
		.from(messageCategory)
		.where(eq(messageCategory.projectId, projectId))
		.orderBy(asc(messageCategory.position), asc(messageCategory.name))
		.all();
}

function categoryInProject(db: Db, projectId: string, categoryId: string): boolean {
	return !!db
		.select({ id: messageCategory.id })
		.from(messageCategory)
		.where(and(eq(messageCategory.id, categoryId), eq(messageCategory.projectId, projectId)))
		.get();
}

export function createCategory(db: Db, projectId: string, name: string): MessageCategory {
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(messageCategory.position)}, -1) + 1` })
		.from(messageCategory)
		.where(eq(messageCategory.projectId, projectId))
		.all();
	return db.insert(messageCategory).values({ projectId, name, position: next }).returning().get();
}

export function renameCategory(
	db: Db,
	projectId: string,
	categoryId: string,
	name: string
): boolean {
	const result = db
		.update(messageCategory)
		.set({ name })
		.where(and(eq(messageCategory.id, categoryId), eq(messageCategory.projectId, projectId)))
		.run();
	return result.changes > 0;
}

/** Delete a category. Its messages stay, without a category. */
export function deleteCategory(db: Db, projectId: string, categoryId: string): boolean {
	const result = db
		.delete(messageCategory)
		.where(and(eq(messageCategory.id, categoryId), eq(messageCategory.projectId, projectId)))
		.run();
	return result.changes > 0;
}

// ---- Messages ----

/** A category id is kept only if it belongs to the project. */
function checkedCategory(db: Db, projectId: string, categoryId: string | null): string | null {
	return categoryId && categoryInProject(db, projectId, categoryId) ? categoryId : null;
}

/**
 * Every message in a project, newest activity first (a new comment bumps a message up),
 * optionally only those in one category.
 */
export function getMessages(
	db: Db,
	projectId: string,
	{ categoryId }: { categoryId?: string } = {}
): MessageSummary[] {
	const comments = db
		.select({
			messageId: messageComment.messageId,
			total: count().as('total'),
			latest: max(messageComment.createdAt).as('latest')
		})
		.from(messageComment)
		.groupBy(messageComment.messageId)
		.as('comments');

	const where = categoryId
		? and(eq(message.projectId, projectId), eq(message.categoryId, categoryId))
		: eq(message.projectId, projectId);

	const rows = db
		.select({
			message,
			category: messageCategory,
			total: comments.total,
			latest: comments.latest
		})
		.from(message)
		.leftJoin(messageCategory, eq(message.categoryId, messageCategory.id))
		.leftJoin(comments, eq(comments.messageId, message.id))
		.where(where)
		.all();

	return rows
		.map(({ message, category, total, latest }) => {
			const latestAt = latest ?? null;
			return {
				...message,
				category,
				commentCount: total ?? 0,
				lastActivityAt: latestAt && latestAt > message.createdAt ? latestAt : message.createdAt
			};
		})
		.sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime());
}

export interface MessageWithComments extends Message {
	category: MessageCategory | null;
	comments: MessageComment[];
}

/** One message with its category and comments (oldest first), only if it's in the project. */
export function getMessage(
	db: Db,
	projectId: string,
	messageId: string
): MessageWithComments | undefined {
	const row = db
		.select({ message, category: messageCategory })
		.from(message)
		.leftJoin(messageCategory, eq(message.categoryId, messageCategory.id))
		.where(and(eq(message.id, messageId), eq(message.projectId, projectId)))
		.get();
	if (!row) return undefined;
	const comments = db
		.select()
		.from(messageComment)
		.where(eq(messageComment.messageId, messageId))
		.orderBy(asc(messageComment.createdAt), asc(messageComment.id))
		.all();
	return { ...row.message, category: row.category, comments };
}

function messageInProject(db: Db, projectId: string, messageId: string): boolean {
	return !!db
		.select({ id: message.id })
		.from(message)
		.where(and(eq(message.id, messageId), eq(message.projectId, projectId)))
		.get();
}

export function createMessage(db: Db, projectId: string, input: MessageInput): Message {
	return db
		.insert(message)
		.values({
			projectId,
			title: input.title,
			body: input.body,
			categoryId: checkedCategory(db, projectId, input.categoryId)
		})
		.returning()
		.get();
}

export function updateMessage(
	db: Db,
	projectId: string,
	messageId: string,
	input: MessageInput,
	now: Date = new Date()
): boolean {
	const result = db
		.update(message)
		.set({
			title: input.title,
			body: input.body,
			categoryId: checkedCategory(db, projectId, input.categoryId),
			updatedAt: now
		})
		.where(and(eq(message.id, messageId), eq(message.projectId, projectId)))
		.run();
	return result.changes > 0;
}

/** Delete a message and its comments. */
export function deleteMessage(db: Db, projectId: string, messageId: string): boolean {
	const result = db
		.delete(message)
		.where(and(eq(message.id, messageId), eq(message.projectId, projectId)))
		.run();
	return result.changes > 0;
}

// ---- Comments ----

export function addComment(
	db: Db,
	projectId: string,
	messageId: string,
	body: string,
	now: Date = new Date()
): MessageComment | undefined {
	if (!messageInProject(db, projectId, messageId)) return undefined;
	return db.insert(messageComment).values({ messageId, body, createdAt: now }).returning().get();
}

/** Where-clause for a comment that sits on a message of the project. */
function commentInProject(projectId: string, messageId: string, commentId: string) {
	return and(
		eq(messageComment.id, commentId),
		eq(messageComment.messageId, messageId),
		sql`exists (select 1 from ${message} where ${message.id} = ${messageComment.messageId} and ${message.projectId} = ${projectId})`
	);
}

export function updateComment(
	db: Db,
	projectId: string,
	messageId: string,
	commentId: string,
	body: string,
	now: Date = new Date()
): boolean {
	const result = db
		.update(messageComment)
		.set({ body, updatedAt: now })
		.where(commentInProject(projectId, messageId, commentId))
		.run();
	return result.changes > 0;
}

export function deleteComment(
	db: Db,
	projectId: string,
	messageId: string,
	commentId: string
): boolean {
	const result = db
		.delete(messageComment)
		.where(commentInProject(projectId, messageId, commentId))
		.run();
	return result.changes > 0;
}
