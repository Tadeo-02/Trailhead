import { beforeEach, describe, expect, it } from 'vitest';
import { project } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	createDoc,
	createFile,
	createFolder,
	createLink,
	deleteFolder,
	deleteItem,
	getFolderContents,
	getFolderPath,
	getFolderTree,
	getItem,
	moveFolder,
	moveItem,
	renameFolder,
	updateDoc,
	updateLink
} from './docs';
import type { Db } from './todos';

describe('docs & files data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
	});

	const file = (id: string, title = 'Logo') => ({
		id,
		title,
		fileName: `${title}.png`,
		mimeType: 'image/png',
		size: 10
	});

	it('lists folders A–Z then the newest items at the top level', () => {
		createFolder(db, projectId, null, 'logos');
		createFolder(db, projectId, null, 'Briefs');
		createDoc(db, projectId, null, { title: 'Old', body: '' });
		const newer = createLink(db, projectId, null, {
			title: 'Figma',
			url: 'https://figma.com/x',
			body: ''
		});
		updateDoc(db, projectId, newer.id, { title: 'x', body: '' }); // a link isn't a doc: no-op
		createDoc(db, otherProjectId, null, { title: 'Elsewhere', body: '' });

		const contents = getFolderContents(db, projectId, null);
		expect(contents.folders.map((f) => f.name)).toEqual(['Briefs', 'logos']);
		expect(contents.items.map((i) => i.title).sort()).toEqual(['Figma', 'Old']);
	});

	it('nests folders and counts what is inside', () => {
		const design = createFolder(db, projectId, null, 'Design');
		const logos = createFolder(db, projectId, design.id, 'Logos');
		createFile(db, projectId, logos.id, file(crypto.randomUUID()));
		createDoc(db, projectId, design.id, { title: 'Brief', body: '' });

		const top = getFolderContents(db, projectId, null);
		expect(top.folders).toHaveLength(1);
		expect(top.folders[0].childCount).toBe(2);
		expect(getFolderPath(db, projectId, logos.id).map((f) => f.name)).toEqual(['Design', 'Logos']);
		expect(getFolderTree(db, projectId).map((t) => t.path.map((f) => f.name).join('/'))).toEqual([
			'Design',
			'Design/Logos'
		]);
	});

	it('ignores a parent folder from another project', () => {
		const foreign = createFolder(db, otherProjectId, null, 'Theirs');
		const doc = createDoc(db, projectId, foreign.id, { title: 'Mine', body: '' });
		expect(doc.folderId).toBeNull();
		expect(moveItem(db, projectId, doc.id, foreign.id)).toBe(false);
	});

	it('renames and moves folders, but never into themselves', () => {
		const a = createFolder(db, projectId, null, 'A');
		const b = createFolder(db, projectId, a.id, 'B');
		expect(renameFolder(db, projectId, a.id, 'Alpha')).toBe(true);
		expect(moveFolder(db, projectId, a.id, b.id)).toBe(false);
		expect(moveFolder(db, projectId, a.id, a.id)).toBe(false);
		expect(moveFolder(db, projectId, b.id, null)).toBe(true);
		expect(getFolderContents(db, projectId, null).folders.map((f) => f.name)).toEqual([
			'Alpha',
			'B'
		]);
	});

	it('deletes a folder with everything inside and reports its files', () => {
		const a = createFolder(db, projectId, null, 'A');
		const b = createFolder(db, projectId, a.id, 'B');
		const f1 = createFile(db, projectId, a.id, file(crypto.randomUUID(), 'one'));
		const f2 = createFile(db, projectId, b.id, file(crypto.randomUUID(), 'two'));
		const doc = createDoc(db, projectId, b.id, { title: 'Doc', body: '' });
		const keep = createFile(db, projectId, null, file(crypto.randomUUID(), 'keep'));

		const removed = deleteFolder(db, projectId, a.id);
		expect(removed?.map((f) => f.id).sort()).toEqual([f1.id, f2.id].sort());
		expect(getItem(db, projectId, doc.id)).toBeUndefined();
		expect(getItem(db, projectId, keep.id)).toBeDefined();
		expect(deleteFolder(db, otherProjectId, keep.id)).toBeUndefined();
	});

	it('edits a link and deletes items only within their project', () => {
		const link = createLink(db, projectId, null, { title: 'x', url: 'https://a.com/', body: '' });
		expect(
			updateLink(db, projectId, link.id, { title: 'Spec', url: 'https://b.com/', body: 'n' })
		).toBe(true);
		expect(getItem(db, projectId, link.id)?.url).toBe('https://b.com/');
		expect(deleteItem(db, otherProjectId, link.id)).toBeUndefined();
		expect(deleteItem(db, projectId, link.id)?.id).toBe(link.id);
	});
});
