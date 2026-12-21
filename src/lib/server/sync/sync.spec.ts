import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { project, todo, todoList } from '../db/schema';
import { createTestDb } from '../db/test-db';
import type { Db } from '../todos';
import { getStatus, push, syncOnce } from './engine';
import { libsqlRemote, type Remote } from './remote';
import { clientOf, installTriggers, uninstallTriggers } from './triggers';

let dir: string;
let online: Client;
let remote: Remote;

async function computer(): Promise<Db> {
	const db = await createTestDb();
	installTriggers(clientOf(db));
	return db;
}

const sync = (db: Db) => syncOnce(clientOf(db), remote);

beforeEach(() => {
	dir = mkdtempSync(path.join(tmpdir(), 'trailhead-sync-'));
	online = createClient({ url: `file:${path.join(dir, 'online.db')}` });
	remote = libsqlRemote(online);
});

afterEach(() => {
	online.close();
	rmSync(dir, { recursive: true, force: true });
});

describe('online sync', () => {
	it('copies new rows from one computer to another', async () => {
		const desktop = await computer();
		const notebook = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'Trailhead' }).run();
		desktop.insert(todoList).values({ id: 'l1', projectId: 'p1', name: 'Launch' }).run();
		desktop.insert(todo).values({ id: 't1', listId: 'l1', title: 'Ship it' }).run();

		expect(await sync(desktop)).toMatchObject({ pushed: 3 });
		expect(await sync(notebook)).toMatchObject({ pushed: 0, pulled: 3 });

		expect(notebook.select().from(todo).all()).toMatchObject([{ id: 't1', title: 'Ship it' }]);
		expect(getStatus(clientOf(notebook)).pending).toBe(0);
	});

	it("doesn't push pulled rows back", async () => {
		const desktop = await computer();
		const notebook = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'A' }).run();
		await sync(desktop);
		await sync(notebook);
		expect(await sync(notebook)).toEqual({ pushed: 0, pulled: 0, skipped: 0 });
	});

	it('keeps the most recent edit of the same row', async () => {
		const desktop = await computer();
		const notebook = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'Old' }).run();
		await sync(desktop);
		await sync(notebook);

		desktop.update(project).set({ name: 'Desktop' }).where(eq(project.id, 'p1')).run();
		await new Promise((r) => setTimeout(r, 5));
		notebook.update(project).set({ name: 'Notebook' }).where(eq(project.id, 'p1')).run();
		await sync(notebook);
		await sync(desktop);
		await sync(notebook);

		for (const db of [desktop, notebook])
			expect(db.select().from(project).get()?.name).toBe('Notebook');
	});

	it('syncs deletes, including the rows they cascade to', async () => {
		const desktop = await computer();
		const notebook = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'A' }).run();
		desktop.insert(todoList).values({ id: 'l1', projectId: 'p1', name: 'L' }).run();
		await sync(desktop);
		await sync(notebook);

		desktop.delete(project).where(eq(project.id, 'p1')).run();
		await sync(desktop);
		await sync(notebook);

		expect(notebook.select().from(project).all()).toEqual([]);
		expect(notebook.select().from(todoList).all()).toEqual([]);
	});

	it('drops a row added here under a parent deleted elsewhere', async () => {
		const desktop = await computer();
		const notebook = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'A' }).run();
		await sync(desktop);
		await sync(notebook);

		desktop.delete(project).where(eq(project.id, 'p1')).run();
		await sync(desktop);
		notebook.insert(todoList).values({ id: 'l1', projectId: 'p1', name: 'New' }).run();
		await sync(notebook);
		await sync(notebook);
		await sync(desktop);

		for (const db of [desktop, notebook]) expect(db.select().from(todoList).all()).toEqual([]);
	});

	it('picks up rows written while change tracking was off', async () => {
		const desktop = await createTestDb();
		desktop.insert(project).values({ id: 'p1', name: 'Before sync' }).run();
		installTriggers(clientOf(desktop));
		uninstallTriggers(clientOf(desktop));
		desktop.delete(project).run();
		desktop.insert(project).values({ id: 'p2', name: 'While off' }).run();
		installTriggers(clientOf(desktop));
		await sync(desktop);

		const notebook = await computer();
		await sync(notebook);
		expect(notebook.select({ id: project.id }).from(project).all()).toEqual([{ id: 'p2' }]);
	});

	it('keeps an edit made while a push was on its way', async () => {
		const desktop = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'First' }).run();
		const slow: Remote = {
			push: async (changes) => {
				desktop.update(project).set({ name: 'Second' }).where(eq(project.id, 'p1')).run();
				await remote.push(changes);
			},
			pull: (after, limit) => remote.pull(after, limit)
		};
		await push(clientOf(desktop), slow);
		expect(getStatus(clientOf(desktop)).pending).toBe(1);

		await sync(desktop);
		const notebook = await computer();
		await sync(notebook);
		expect(notebook.select().from(project).get()?.name).toBe('Second');
	});

	it('records the error when the online database is unreachable', async () => {
		const desktop = await computer();
		desktop.insert(project).values({ id: 'p1', name: 'A' }).run();
		const down: Remote = {
			push: () => Promise.reject(new Error('offline')),
			pull: () => Promise.reject(new Error('offline'))
		};
		await expect(syncOnce(clientOf(desktop), down)).rejects.toThrow('offline');
		expect(getStatus(clientOf(desktop))).toMatchObject({ lastError: 'offline', pending: 1 });

		await sync(desktop);
		expect(getStatus(clientOf(desktop))).toMatchObject({ lastError: null, pending: 0 });
	});
});

describe('libsqlRemote', () => {
	it('tries to create its table again after a failed first try', async () => {
		let calls = 0;
		const flaky = {
			batch: (...args: Parameters<Client['batch']>) =>
				++calls === 1 ? Promise.reject(new Error('busy')) : online.batch(...args),
			execute: (...args: Parameters<Client['execute']>) => online.execute(...args)
		} as unknown as Client;
		const r = libsqlRemote(flaky);
		await expect(r.pull(0, 10)).rejects.toThrow('busy');
		await expect(r.pull(0, 10)).resolves.toEqual([]);
	});
});
