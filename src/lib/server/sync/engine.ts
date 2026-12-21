// The sync job: push rows changed here to the online database, then pull rows
// other computers changed. The local SQLite file stays the app's only database;
// this just keeps it and the online copy in step, a little at a time.
import type { Database } from 'better-sqlite3';
import type { PulledChange, Remote, RemoteChange } from './remote';
import {
	APPLYING_KEY,
	NOW_MS,
	keyExpr,
	q,
	schemaFingerprint,
	syncedTables,
	type TableInfo
} from './triggers';

const BATCH = 500;
const PULL_PAGE = 1000;

export interface SyncResult {
	pushed: number;
	pulled: number;
	/** Pulled rows that couldn't be saved here (e.g. a duplicate of a unique value). */
	skipped: number;
}

export interface SyncStatus {
	device: string;
	/** Rows changed here that aren't online yet. */
	pending: number;
	lastSyncAt: Date | null;
	lastError: string | null;
	lastResult: SyncResult | null;
}

// --- sync_state ---------------------------------------------------------------

function getState(client: Database, key: string): string | undefined {
	return client.prepare(`SELECT value FROM sync_state WHERE key = ?`).pluck().get(key) as
		string | undefined;
}

function setState(client: Database, key: string, value: string | null) {
	if (value === null) client.prepare(`DELETE FROM sync_state WHERE key = ?`).run(key);
	else
		client
			.prepare(
				`INSERT INTO sync_state (key, value) VALUES (?, ?)
				ON CONFLICT (key) DO UPDATE SET value = excluded.value`
			)
			.run(key, value);
}

/** This computer's id, made the first time it's needed. */
export function deviceId(client: Database): string {
	let id = getState(client, 'device');
	if (!id) {
		id = crypto.randomUUID();
		setState(client, 'device', id);
	}
	return id;
}

export function getStatus(client: Database): SyncStatus {
	const at = getState(client, 'last_sync_at');
	const result = getState(client, 'last_result');
	return {
		device: deviceId(client),
		pending: client
			.prepare(`SELECT count(*) FROM sync_row WHERE dirty = 1`)
			.pluck()
			.get() as number,
		lastSyncAt: at ? new Date(Number(at)) : null,
		lastError: getState(client, 'last_error') ?? null,
		lastResult: result ? (JSON.parse(result) as SyncResult) : null
	};
}

/**
 * Pull everything again when tables or columns changed since the last pull, so rows
 * for a table this computer didn't have yet (an older app version) aren't missed.
 */
export function checkSchema(client: Database) {
	const fingerprint = schemaFingerprint(syncedTables(client));
	if (getState(client, 'schema') !== fingerprint) {
		setState(client, 'pull_cursor', '0');
		setState(client, 'schema', fingerprint);
	}
}

// --- push -------------------------------------------------------------------

const whereKey = (t: TableInfo) => t.key.map((k) => `${q(k)} IS ?`).join(' AND ');

function readRow(client: Database, t: TableInfo, key: string): Record<string, unknown> | null {
	const values = JSON.parse(key) as unknown[];
	const row = client.prepare(`SELECT * FROM ${q(t.name)} WHERE ${whereKey(t)}`).get(...values);
	return (row as Record<string, unknown> | undefined) ?? null;
}

/** Send rows changed here to the online database. Returns how many were sent. */
export async function push(client: Database, remote: Remote): Promise<number> {
	const device = deviceId(client);
	const tables = new Map(syncedTables(client).map((t) => [t.name, t]));
	const dirty = client.prepare(
		`SELECT tbl, pk, version, deleted FROM sync_row WHERE dirty = 1
		ORDER BY version LIMIT ? OFFSET ?`
	);
	const clean = client.prepare(
		`UPDATE sync_row SET dirty = 0 WHERE tbl = ? AND pk = ? AND version = ?`
	);
	let pushed = 0;
	let offset = 0;
	for (;;) {
		const rows = dirty.all(BATCH, offset) as {
			tbl: string;
			pk: string;
			version: number;
			deleted: number;
		}[];
		if (rows.length === 0) break;
		const changes: RemoteChange[] = rows.map((r) => {
			const t = tables.get(r.tbl);
			const data = r.deleted || !t ? null : readRow(client, t, r.pk);
			return { table: r.tbl, key: r.pk, data, version: r.version, device };
		});
		await remote.push(changes);
		// A row edited again while the push was on its way keeps its newer version and stays dirty.
		let cleaned = 0;
		client.transaction(() => {
			for (const c of changes) cleaned += clean.run(c.table, c.key, c.version).changes;
		})();
		pushed += changes.length;
		// Rows still dirty were skipped by `clean`; step past them.
		offset += changes.length - cleaned;
		if (rows.length < BATCH) break;
	}
	return pushed;
}

// --- pull -------------------------------------------------------------------

/** Fetch every change other computers made since the last pull. */
async function fetchChanges(client: Database, remote: Remote): Promise<PulledChange[]> {
	let cursor = Number(getState(client, 'pull_cursor') ?? 0);
	const all: PulledChange[] = [];
	for (;;) {
		const page = await remote.pull(cursor, PULL_PAGE);
		all.push(...page);
		if (page.length < PULL_PAGE) break;
		cursor = page[page.length - 1].seq;
	}
	return all;
}

/**
 * Save pulled changes here, in one transaction. A row changed here more recently
 * than the pulled version keeps the local edit (it goes online on the next push).
 */
export function applyChanges(client: Database, changes: PulledChange[]): SyncResult {
	const result: SyncResult = { pushed: 0, pulled: 0, skipped: 0 };
	if (changes.length === 0) return result;
	const device = deviceId(client);
	const tables = new Map(syncedTables(client).map((t) => [t.name, t]));
	const local = client.prepare(`SELECT version FROM sync_row WHERE tbl = ? AND pk = ?`).pluck();
	const record = client.prepare(
		`INSERT INTO sync_row (tbl, pk, version, deleted, dirty) VALUES (?, ?, ?, ?, 0)
		ON CONFLICT (tbl, pk) DO UPDATE SET
			version = excluded.version, deleted = excluded.deleted, dirty = 0`
	);

	client.transaction(() => {
		setState(client, APPLYING_KEY, '1');
		// Parents and children can arrive in any order; foreign keys are checked at commit.
		client.pragma('defer_foreign_keys = ON');
		for (const c of changes) {
			const t = tables.get(c.table);
			if (c.device === device || !t) continue;
			const mine = local.get(c.table, c.key) as number | undefined;
			if (mine !== undefined && mine >= c.version) continue;
			try {
				// A savepoint, so one bad row doesn't undo the rest.
				client.transaction(() => {
					applyOne(client, t, c);
					record.run(c.table, c.key, c.version, c.data ? 0 : 1);
				})();
				result.pulled++;
			} catch (error) {
				if (!isConstraintError(error)) throw error;
				result.skipped++;
			}
		}
		removeOrphans(client, tables);
		setState(client, APPLYING_KEY, null);
		setState(client, 'pull_cursor', String(changes[changes.length - 1].seq));
	})();
	return result;
}

function applyOne(client: Database, t: TableInfo, c: RemoteChange) {
	const keyValues = JSON.parse(c.key) as unknown[];
	if (!c.data) {
		client.prepare(`DELETE FROM ${q(t.name)} WHERE ${whereKey(t)}`).run(...keyValues);
		return;
	}
	// Only columns this computer's tables have; unknown ones come from a newer app version.
	const columns = t.columns.filter((col) => col in c.data!);
	const rest = columns.filter((col) => !t.key.includes(col));
	const sql = `INSERT INTO ${q(t.name)} (${columns.map(q).join(', ')})
		VALUES (${columns.map(() => '?').join(', ')})
		ON CONFLICT (${t.key.map(q).join(', ')}) DO ${
			rest.length
				? `UPDATE SET ${rest.map((col) => `${q(col)} = excluded.${q(col)}`).join(', ')}`
				: 'NOTHING'
		}`;
	client.prepare(sql).run(...columns.map((col) => toSqlite(c.data![col])));
}

function toSqlite(value: unknown) {
	if (typeof value === 'boolean') return value ? 1 : 0;
	if (value !== null && typeof value === 'object') return JSON.stringify(value);
	return value;
}

function isConstraintError(error: unknown) {
	return (
		error instanceof Error &&
		'code' in error &&
		typeof error.code === 'string' &&
		error.code.startsWith('SQLITE_CONSTRAINT')
	);
}

/**
 * Delete rows left pointing at a parent that's gone, e.g. a to-do added here to a list
 * another computer deleted. That's what the foreign key's cascade would have done.
 */
function removeOrphans(client: Database, tables: Map<string, TableInfo>) {
	for (let round = 0; round < 10; round++) {
		const orphans = client.pragma('foreign_key_check') as { table: string; rowid: number }[];
		if (orphans.length === 0) return;
		for (const { table, rowid } of orphans) {
			const t = tables.get(table);
			if (!t) continue;
			const key = client
				.prepare(`SELECT ${keyExpr(t)} FROM ${q(table)} WHERE rowid = ?`)
				.pluck()
				.get(rowid) as string | undefined;
			if (key === undefined) continue;
			client.prepare(`DELETE FROM ${q(table)} WHERE rowid = ?`).run(rowid);
			// The triggers are quiet while applying, so note the delete by hand: it goes online next push.
			client
				.prepare(
					`INSERT INTO sync_row (tbl, pk, version, deleted, dirty) VALUES (?, ?, ${NOW_MS}, 1, 1)
					ON CONFLICT (tbl, pk) DO UPDATE SET
						version = max(sync_row.version + 1, excluded.version), deleted = 1, dirty = 1`
				)
				.run(table, key);
		}
	}
}

/** Pull and save changes from other computers. */
export async function pull(client: Database, remote: Remote): Promise<SyncResult> {
	return applyChanges(client, await fetchChanges(client, remote));
}

// --- one full round ---------------------------------------------------------

/** Push, then pull, and remember how it went for the status page. */
export async function syncOnce(client: Database, remote: Remote): Promise<SyncResult> {
	try {
		const pushed = await push(client, remote);
		const result = { ...(await pull(client, remote)), pushed };
		setState(client, 'last_sync_at', String(Date.now()));
		setState(client, 'last_result', JSON.stringify(result));
		setState(client, 'last_error', null);
		return result;
	} catch (error) {
		setState(client, 'last_error', error instanceof Error ? error.message : String(error));
		throw error;
	}
}
