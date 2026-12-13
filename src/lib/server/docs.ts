// Docs & Files data layer. Every function takes the database, so tests can pass an in-memory one.
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { docsFolder, docsItem, type DocsFolder, type DocsItem } from './db/schema';
import type { Db } from './todos';
import type { DocInput, FileDetailsInput, LinkInput } from '#lib/docs.ts';

// ---- Folders ----

export interface FolderSummary extends DocsFolder {
	/** Folders and items directly inside. */
	childCount: number;
}

export interface FolderOption {
	id: string;
	/** Root first, ending with this folder. */
	path: DocsFolder[];
}

export function getFolder(db: Db, projectId: string, folderId: string): DocsFolder | undefined {
	return db
		.select()
		.from(docsFolder)
		.where(and(eq(docsFolder.id, folderId), eq(docsFolder.projectId, projectId)))
		.get();
}

/** Every folder in a project, each with its path, in tree order (parents before children). */
export function getFolderTree(db: Db, projectId: string): FolderOption[] {
	const all = db
		.select()
		.from(docsFolder)
		.where(eq(docsFolder.projectId, projectId))
		.orderBy(asc(docsFolder.name))
		.all();
	const children = new Map<string | null, DocsFolder[]>();
	for (const f of all) {
		const siblings = children.get(f.parentId) ?? [];
		siblings.push(f);
		children.set(f.parentId, siblings);
	}
	const out: FolderOption[] = [];
	const walk = (parentId: string | null, path: DocsFolder[]) => {
		for (const f of children.get(parentId) ?? []) {
			const here = [...path, f];
			out.push({ id: f.id, path: here });
			walk(f.id, here);
		}
	};
	walk(null, []);
	return out;
}

/** The folders from the top level down to this one, for breadcrumbs. */
export function getFolderPath(db: Db, projectId: string, folderId: string): DocsFolder[] {
	const path: DocsFolder[] = [];
	const seen = new Set<string>();
	let current = getFolder(db, projectId, folderId);
	while (current && !seen.has(current.id)) {
		seen.add(current.id);
		path.unshift(current);
		current = current.parentId ? getFolder(db, projectId, current.parentId) : undefined;
	}
	return path;
}

/** This folder's id and the ids of every folder inside it, at any depth. */
function folderAndDescendants(db: Db, folderId: string): string[] {
	const rows = db.all<{ id: string }>(sql`
		with recursive tree(id) as (
			select ${folderId}
			union all
			select ${docsFolder.id} from ${docsFolder} join tree on ${docsFolder.parentId} = tree.id
		)
		select id from tree`);
	return rows.map((r) => r.id);
}

function parentWhere(
	column: typeof docsFolder.parentId | typeof docsItem.folderId,
	id: string | null
) {
	return id ? eq(column, id) : isNull(column);
}

export interface FolderContents {
	folders: FolderSummary[];
	items: DocsItem[];
}

/**
 * What sits directly in a folder (or at the top level when folderId is null):
 * folders A–Z, then items with the most recently changed first.
 */
export function getFolderContents(
	db: Db,
	projectId: string,
	folderId: string | null
): FolderContents {
	const subfolders = db
		.select({ parentId: docsFolder.parentId, n: count().as('folder_count') })
		.from(docsFolder)
		.groupBy(docsFolder.parentId)
		.as('subfolders');
	const subitems = db
		.select({ folderId: docsItem.folderId, n: count().as('item_count') })
		.from(docsItem)
		.groupBy(docsItem.folderId)
		.as('subitems');

	const folders = db
		.select({ folder: docsFolder, folders: subfolders.n, items: subitems.n })
		.from(docsFolder)
		.leftJoin(subfolders, eq(subfolders.parentId, docsFolder.id))
		.leftJoin(subitems, eq(subitems.folderId, docsFolder.id))
		.where(and(eq(docsFolder.projectId, projectId), parentWhere(docsFolder.parentId, folderId)))
		.orderBy(sql`${docsFolder.name} collate nocase`)
		.all()
		.map(({ folder, folders, items }) => ({
			...folder,
			childCount: (folders ?? 0) + (items ?? 0)
		}));

	const items = db
		.select()
		.from(docsItem)
		.where(and(eq(docsItem.projectId, projectId), parentWhere(docsItem.folderId, folderId)))
		.orderBy(desc(sql`coalesce(${docsItem.updatedAt}, ${docsItem.createdAt})`), asc(docsItem.title))
		.all();

	return { folders, items };
}

/** A parent folder id is kept only if it belongs to the project; otherwise the top level. */
function checkedFolder(db: Db, projectId: string, folderId: string | null): string | null {
	return folderId && getFolder(db, projectId, folderId) ? folderId : null;
}

export function createFolder(
	db: Db,
	projectId: string,
	parentId: string | null,
	name: string
): DocsFolder {
	return db
		.insert(docsFolder)
		.values({ projectId, parentId: checkedFolder(db, projectId, parentId), name })
		.returning()
		.get();
}

export function renameFolder(db: Db, projectId: string, folderId: string, name: string): boolean {
	const result = db
		.update(docsFolder)
		.set({ name })
		.where(and(eq(docsFolder.id, folderId), eq(docsFolder.projectId, projectId)))
		.run();
	return result.changes > 0;
}

/**
 * Move a folder into another one (or to the top level with null).
 * Refuses to move a folder into itself or anything inside it.
 */
export function moveFolder(
	db: Db,
	projectId: string,
	folderId: string,
	parentId: string | null
): boolean {
	if (!getFolder(db, projectId, folderId)) return false;
	if (parentId) {
		if (!getFolder(db, projectId, parentId)) return false;
		if (folderAndDescendants(db, folderId).includes(parentId)) return false;
	}
	db.update(docsFolder).set({ parentId }).where(eq(docsFolder.id, folderId)).run();
	return true;
}

/**
 * Delete a folder with everything in it. Returns the uploaded files that were inside,
 * so the caller can remove them from disk; undefined if the folder isn't in the project.
 */
export function deleteFolder(db: Db, projectId: string, folderId: string): DocsItem[] | undefined {
	if (!getFolder(db, projectId, folderId)) return undefined;
	const ids = folderAndDescendants(db, folderId);
	const files = db
		.select()
		.from(docsItem)
		.where(and(inArray(docsItem.folderId, ids), eq(docsItem.kind, 'file')))
		.all();
	db.delete(docsFolder).where(eq(docsFolder.id, folderId)).run();
	return files;
}

// ---- Items ----

export function getItem(db: Db, projectId: string, itemId: string): DocsItem | undefined {
	return db
		.select()
		.from(docsItem)
		.where(and(eq(docsItem.id, itemId), eq(docsItem.projectId, projectId)))
		.get();
}

export function createDoc(
	db: Db,
	projectId: string,
	folderId: string | null,
	input: DocInput
): DocsItem {
	return db
		.insert(docsItem)
		.values({
			projectId,
			folderId: checkedFolder(db, projectId, folderId),
			kind: 'doc',
			title: input.title,
			body: input.body
		})
		.returning()
		.get();
}

export function createLink(
	db: Db,
	projectId: string,
	folderId: string | null,
	input: LinkInput
): DocsItem {
	return db
		.insert(docsItem)
		.values({
			projectId,
			folderId: checkedFolder(db, projectId, folderId),
			kind: 'link',
			title: input.title,
			url: input.url,
			body: input.body
		})
		.returning()
		.get();
}

export interface FileMeta {
	/** Chosen up front so the bytes can be written to disk under it before the row exists. */
	id: string;
	title: string;
	fileName: string;
	mimeType: string;
	size: number;
}

export function createFile(
	db: Db,
	projectId: string,
	folderId: string | null,
	meta: FileMeta
): DocsItem {
	return db
		.insert(docsItem)
		.values({
			id: meta.id,
			projectId,
			folderId: checkedFolder(db, projectId, folderId),
			kind: 'file',
			title: meta.title,
			fileName: meta.fileName,
			mimeType: meta.mimeType,
			size: meta.size
		})
		.returning()
		.get();
}

function updateKind(
	db: Db,
	projectId: string,
	itemId: string,
	kind: DocsItem['kind'],
	values: Partial<DocsItem>,
	now: Date
): boolean {
	const result = db
		.update(docsItem)
		.set({ ...values, updatedAt: now })
		.where(and(eq(docsItem.id, itemId), eq(docsItem.projectId, projectId), eq(docsItem.kind, kind)))
		.run();
	return result.changes > 0;
}

export function updateDoc(
	db: Db,
	projectId: string,
	itemId: string,
	input: DocInput,
	now: Date = new Date()
): boolean {
	return updateKind(db, projectId, itemId, 'doc', input, now);
}

export function updateLink(
	db: Db,
	projectId: string,
	itemId: string,
	input: LinkInput,
	now: Date = new Date()
): boolean {
	return updateKind(db, projectId, itemId, 'link', input, now);
}

export function updateFileDetails(
	db: Db,
	projectId: string,
	itemId: string,
	input: FileDetailsInput,
	now: Date = new Date()
): boolean {
	return updateKind(db, projectId, itemId, 'file', input, now);
}

/** Move an item into a folder of the same project, or to the top level with null. */
export function moveItem(
	db: Db,
	projectId: string,
	itemId: string,
	folderId: string | null
): boolean {
	if (folderId && !getFolder(db, projectId, folderId)) return false;
	const result = db
		.update(docsItem)
		.set({ folderId })
		.where(and(eq(docsItem.id, itemId), eq(docsItem.projectId, projectId)))
		.run();
	return result.changes > 0;
}

/** Delete an item. Returns it (so an uploaded file can be removed from disk), or undefined. */
export function deleteItem(db: Db, projectId: string, itemId: string): DocsItem | undefined {
	return db
		.delete(docsItem)
		.where(and(eq(docsItem.id, itemId), eq(docsItem.projectId, projectId)))
		.returning()
		.get();
}
