// The online side of sync. The online database holds one row per synced app row
// (its latest data, or null once deleted) in a single table, `trailhead_sync`.
// Every write gets the next `seq`, so a computer asks only for what changed since
// the last `seq` it saw. A push only replaces a row when its version is newer:
// the most recent edit wins, whichever computer it came from.
import type { Client, InStatement } from '@libsql/client';

export interface RemoteChange {
	table: string;
	/** The row's primary key as a JSON array. */
	key: string;
	/** Column values, or null when the row was deleted. */
	data: Record<string, unknown> | null;
	/** Milliseconds since 1970 of the change. */
	version: number;
	/** The computer that made the change. */
	device: string;
}

export interface PulledChange extends RemoteChange {
	seq: number;
}

export interface Remote {
	/** Store changes; an older version than the one stored is ignored. */
	push(changes: RemoteChange[]): Promise<void>;
	/** Changes with seq greater than `after`, oldest first, at most `limit`. */
	pull(after: number, limit: number): Promise<PulledChange[]>;
}

const SETUP = [
	`CREATE TABLE IF NOT EXISTS trailhead_sync (
		seq INTEGER NOT NULL,
		tbl TEXT NOT NULL,
		pk TEXT NOT NULL,
		data TEXT,
		version INTEGER NOT NULL,
		device TEXT NOT NULL,
		PRIMARY KEY (tbl, pk)
	)`,
	`CREATE INDEX IF NOT EXISTS trailhead_sync_seq ON trailhead_sync (seq)`
];

const UPSERT = `INSERT INTO trailhead_sync (seq, tbl, pk, data, version, device)
	VALUES ((SELECT coalesce(max(seq), 0) + 1 FROM trailhead_sync), ?, ?, ?, ?, ?)
	ON CONFLICT (tbl, pk) DO UPDATE SET
		seq = excluded.seq, data = excluded.data, version = excluded.version, device = excluded.device
	WHERE excluded.version > trailhead_sync.version`;

/** A Remote backed by a libSQL database: Turso, a self-hosted sqld, or a local file in tests. */
export function libsqlRemote(client: Client): Remote {
	let ready: Promise<unknown> | undefined;
	// Create the table once; a failed try (offline, busy) is retried on the next sync.
	const setup = () =>
		(ready ??= client.batch(SETUP, 'write').catch((error: unknown) => {
			ready = undefined;
			throw error;
		}));
	return {
		async push(changes) {
			if (changes.length === 0) return;
			await setup();
			const statements: InStatement[] = changes.map((c) => ({
				sql: UPSERT,
				args: [c.table, c.key, c.data && JSON.stringify(c.data), c.version, c.device]
			}));
			// One batch is one transaction: all of it lands, or none.
			await client.batch(statements, 'write');
		},
		async pull(after, limit) {
			await setup();
			const result = await client.execute({
				sql: `SELECT seq, tbl, pk, data, version, device FROM trailhead_sync
					WHERE seq > ? ORDER BY seq LIMIT ?`,
				args: [after, limit]
			});
			return result.rows.map((r) => ({
				seq: Number(r.seq),
				table: r.tbl as string,
				key: r.pk as string,
				data: r.data == null ? null : (JSON.parse(r.data as string) as Record<string, unknown>),
				version: Number(r.version),
				device: r.device as string
			}));
		}
	};
}
