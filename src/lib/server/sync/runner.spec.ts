import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heyReadCount, memoryRemote } from './test-remote';
import { heyRead, project } from '../db/schema';
import { createTestDb } from '../db/test-db';
import type { Db } from '../todos';
import { applyChanges, checkSchema, deviceId, getStatus, syncOnce } from './engine';
import { startSync } from './runner';
import { clientOf, installTriggers } from './triggers';
import { syncHeader, syncNow, syncPage } from './view';

const config = { url: 'libsql://example.turso.io', token: 't', intervalSeconds: 60 };
const now = new Date();

let db: Db;
beforeEach(async () => {
	db = await createTestDb();
});
afterEach(() => {
	vi.useRealTimers();
});

const triggerCount = () =>
	clientOf(db)
		.prepare(`SELECT count(*) FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'sync_%'`)
		.pluck()
		.get() as number;

describe('startSync', () => {
	it('switches change tracking off without an online database', async () => {
		installTriggers(clientOf(db));
		const runner = startSync(clientOf(db), { ...config, url: '' });
		expect(runner.enabled).toBe(false);
		expect(triggerCount()).toBe(0);
		await expect(runner.run()).rejects.toThrow('Sync is off');
		runner.stop();
		expect(syncHeader(clientOf(db), runner, now)).toEqual({ health: 'off', label: 'Sync is off' });
	});

	it('syncs right away, then on a timer, one round at a time', async () => {
		vi.useFakeTimers();
		const remote = memoryRemote();
		db.insert(project).values({ id: 'p1', name: 'A' }).run();
		const runner = startSync(clientOf(db), config, remote);
		expect(runner.enabled).toBe(true);
		expect(triggerCount()).toBeGreaterThan(0);

		// A "Sync now" while the first round runs joins it.
		expect(runner.run()).toBe(runner.run());
		await vi.waitFor(() => expect(remote.rows.size).toBe(1));

		db.insert(project).values({ id: 'p2', name: 'B' }).run();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(remote.rows.size).toBe(2);
		runner.stop();
	});

	it('keeps going after a failed round', async () => {
		vi.useFakeTimers();
		const remote = memoryRemote();
		remote.failNext = 'offline';
		const runner = startSync(clientOf(db), config, remote);
		await vi.waitFor(() => expect(getStatus(clientOf(db)).lastError).toBe('offline'));
		expect(await syncNow(runner)).toEqual({ result: { pushed: 0, pulled: 0, skipped: 0 } });
		runner.stop();
	});
});

describe('sync page', () => {
	it('shows the last result and turns failures into a message', async () => {
		const remote = memoryRemote();
		const runner = startSync(clientOf(db), config, remote);
		await runner.run();
		runner.stop();
		const page = syncPage(clientOf(db), runner, new Date());
		expect(page).toMatchObject({
			enabled: true,
			summary: { health: 'ok' },
			pending: 0,
			lastError: null,
			lastResult: { pushed: 0, pulled: 0, skipped: 0 },
			device: deviceId(clientOf(db))
		});

		remote.failNext = 'down';
		expect(await syncNow(runner)).toEqual({ error: 'down' });
	});
});

describe('engine edge cases', () => {
	it('sends and receives more rows than fit in one batch', async () => {
		const remote = memoryRemote();
		installTriggers(clientOf(db));
		const rows = Array.from({ length: 1201 }, (_, i) => ({ key: `k${i}` }));
		db.insert(heyRead).values(rows).run();
		expect(await syncOnce(clientOf(db), remote)).toMatchObject({ pushed: 1201 });

		const other = await createTestDb();
		installTriggers(clientOf(other));
		expect(await syncOnce(clientOf(other), remote)).toMatchObject({ pulled: 1201 });
		expect(heyReadCount(other)).toBe(1201);
	});

	it('skips a pulled row that clashes with a unique value here', () => {
		const client = clientOf(db);
		installTriggers(client);
		client.exec(`
			INSERT INTO project (id, name, created_at) VALUES ('p1', 'A', 0);
			INSERT INTO checkin_question (id, project_id, prompt, starts_on, created_at)
				VALUES ('q1', 'p1', 'How?', '2026-01-01', 0);
			INSERT INTO checkin_answer (id, question_id, asked_on, body, created_at)
				VALUES ('mine', 'q1', '2026-01-02', 'here', 0);
		`);
		const clash = {
			seq: 1,
			table: 'checkin_answer',
			key: '["theirs"]',
			data: {
				id: 'theirs',
				question_id: 'q1',
				asked_on: '2026-01-02',
				body: 'there',
				created_at: 0
			},
			version: Date.now() + 1000,
			device: 'other'
		};
		const unknownTable = { ...clash, seq: 2, table: 'not_here' };
		expect(applyChanges(client, [clash, unknownTable])).toEqual({
			pushed: 0,
			pulled: 0,
			skipped: 1
		});
	});

	it('rethrows errors that are not a clash', () => {
		const client = clientOf(db);
		const broken = {
			seq: 1,
			table: 'project',
			key: '["p1"]',
			data: { id: 'p1', name: null, created_at: 0 },
			version: 1,
			device: 'other'
		};
		expect(
			applyChanges(client, [{ ...broken, data: { id: 'p1', name: 'x', created_at: 0 } }])
		).toMatchObject({ pulled: 1 });
		expect(() => applyChanges(client, [{ ...broken, seq: 2, key: 'not json' }])).toThrow();
	});

	it('pulls everything again after the tables change', () => {
		const client = clientOf(db);
		checkSchema(client);
		client.prepare(`UPDATE sync_state SET value = '42' WHERE key = 'pull_cursor'`).run();
		checkSchema(client);
		expect(
			client.prepare(`SELECT value FROM sync_state WHERE key = 'pull_cursor'`).pluck().get()
		).toBe('42');
		client.exec(`ALTER TABLE project ADD COLUMN extra TEXT`);
		checkSchema(client);
		expect(
			client.prepare(`SELECT value FROM sync_state WHERE key = 'pull_cursor'`).pluck().get()
		).toBe('0');
	});
});
