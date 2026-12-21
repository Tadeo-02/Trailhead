// Change tracking for online sync. SQLite triggers on every app table note each
// inserted, updated or deleted row in `sync_row`, so the app keeps writing the local
// file exactly as before and the sync job (engine.ts) finds out later what to push.
//
// Triggers are rebuilt from the live tables every time the app starts, because
// `npm run db:push` can recreate a table (and drop its triggers) when the schema changes.
import type { Database } from 'better-sqlite3';

/** Current time in milliseconds, computed inside SQLite. */
export const NOW_MS = `CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)`;

/** While this key is in sync_state the triggers stay quiet: changes pulled from online aren't pushed back. */
export const APPLYING_KEY = 'applying';

const TRIGGER_PREFIX = 'sync_';
// Sync's own tables, SQLite's and drizzle's bookkeeping are never synced.
const SKIP_TABLE = /^(sync_|sqlite_|__drizzle|_litestream|libsql_)/;

export interface TableInfo {
	name: string;
	columns: string[];
	/** Primary key columns, in key order. */
	key: string[];
}

/** Quote an SQL identifier. */
export const q = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** SQL that builds a row's key as a JSON array, e.g. json_array(NEW."id"). */
export const keyExpr = (t: TableInfo, prefix?: string) =>
	`json_array(${t.key.map((k) => (prefix ? `${prefix}.${q(k)}` : q(k))).join(', ')})`;

/** Every app table that can be synced: it has a primary key, so a row means the same on every computer. */
export function syncedTables(client: Database): TableInfo[] {
	const names = client
		.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
		.pluck()
		.all() as string[];
	return names
		.filter((name) => !SKIP_TABLE.test(name))
		.map((name) => {
			const cols = client.prepare(`SELECT name, pk FROM pragma_table_info(?)`).all(name) as {
				name: string;
				pk: number;
			}[];
			const key = cols
				.filter((c) => c.pk > 0)
				.sort((a, b) => a.pk - b.pk)
				.map((c) => c.name);
			return { name, columns: cols.map((c) => c.name), key };
		})
		.filter((t) => t.key.length > 0);
}

/** A short text that changes whenever a synced table or column is added or removed. */
export function schemaFingerprint(tables: TableInfo[]): string {
	return tables.map((t) => `${t.name}(${t.columns.join(',')})`).join(';');
}

/** SQL that records one change to a row of `t` in sync_row. */
function mark(t: TableInfo, keySql: string, deleted: 0 | 1, where = '') {
	return `INSERT INTO sync_row (tbl, pk, version, deleted, dirty)
		SELECT '${t.name.replaceAll("'", "''")}', ${keySql}, ${NOW_MS}, ${deleted}, 1 ${where || 'WHERE true'}
		ON CONFLICT (tbl, pk) DO UPDATE SET
			version = max(sync_row.version + 1, excluded.version),
			deleted = excluded.deleted,
			dirty = 1;`;
}

function dropTriggers(client: Database) {
	const names = client
		.prepare(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE ?`)
		.pluck()
		.all(`${TRIGGER_PREFIX}%`) as string[];
	for (const name of names) client.exec(`DROP TRIGGER IF EXISTS ${q(name)}`);
}

/** Remove change tracking (sync switched off). */
export function uninstallTriggers(client: Database) {
	client.transaction(() => dropTriggers(client))();
}

/**
 * (Re)create the triggers for every synced table, then bring sync_row up to date with
 * rows that changed while no triggers were there (sync was off, or db:push rebuilt a table).
 */
export function installTriggers(client: Database) {
	const quiet = `WHEN NOT EXISTS (SELECT 1 FROM sync_state WHERE key = '${APPLYING_KEY}')`;
	client.transaction(() => {
		dropTriggers(client);
		for (const t of syncedTables(client)) {
			const name = (op: string) => q(`${TRIGGER_PREFIX}${op}_${t.name}`);
			client.exec(`
				CREATE TRIGGER ${name('ins')} AFTER INSERT ON ${q(t.name)} ${quiet}
				BEGIN ${mark(t, keyExpr(t, 'NEW'), 0)} END;
				CREATE TRIGGER ${name('upd')} AFTER UPDATE ON ${q(t.name)} ${quiet}
				BEGIN
					${mark(t, keyExpr(t, 'OLD'), 1, `WHERE ${keyExpr(t, 'OLD')} <> ${keyExpr(t, 'NEW')}`)}
					${mark(t, keyExpr(t, 'NEW'), 0)}
				END;
				CREATE TRIGGER ${name('del')} AFTER DELETE ON ${q(t.name)} ${quiet}
				BEGIN ${mark(t, keyExpr(t, 'OLD'), 1)} END;
			`);
			reconcile(client, t);
		}
	})();
}

/** Mark rows that sync_row doesn't know about (or thinks deleted) as new, and missing rows as deleted. */
function reconcile(client: Database, t: TableInfo) {
	const name = t.name.replaceAll("'", "''");
	client.exec(`
		INSERT INTO sync_row (tbl, pk, version, deleted, dirty)
		SELECT '${name}', ${keyExpr(t)}, ${NOW_MS}, 0, 1 FROM ${q(t.name)} WHERE true
		ON CONFLICT (tbl, pk) DO UPDATE SET
			version = max(sync_row.version + 1, excluded.version), deleted = 0, dirty = 1
		WHERE sync_row.deleted = 1;
		UPDATE sync_row SET version = max(version + 1, ${NOW_MS}), deleted = 1, dirty = 1
		WHERE tbl = '${name}' AND deleted = 0
			AND pk NOT IN (SELECT ${keyExpr(t)} FROM ${q(t.name)});
	`);
}

/** The better-sqlite3 connection under a drizzle database. */
export function clientOf(db: object): Database {
	return (db as { $client: Database }).$client;
}
