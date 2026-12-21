import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { openDatabase, resolveConfig } from './config.ts';
import { project } from '#lib/server/db/schema.ts';

function checkout(env?: string, withDb = true) {
	const root = mkdtempSync(path.join(os.tmpdir(), 'trailhead-mcp-'));
	if (env !== undefined) writeFileSync(path.join(root, '.env'), env);
	if (withDb) {
		const db = new Database(path.join(root, 'local.db'));
		db.exec(
			"create table project (id text primary key, name text not null, description text, pinned integer not null default 0, starts_on text, ends_on text, hill_placement text not null default 'top', created_at integer not null)"
		);
		db.close();
	}
	return root;
}

describe('resolveConfig', () => {
	it('reads relative paths from .env against the checkout', () => {
		const root = checkout('DATABASE_URL=local.db\nUPLOADS_DIR=files\n');
		expect(resolveConfig(root)).toEqual({
			databaseFile: path.join(root, 'local.db'),
			uploadsDir: path.join(root, 'files')
		});
	});

	it('lets the environment win and defaults uploads to ./uploads', () => {
		const root = checkout('DATABASE_URL=missing.db\n');
		const config = resolveConfig(root, { DATABASE_URL: path.join(root, 'local.db') });
		expect(config.uploadsDir).toBe(path.join(root, 'uploads'));
	});

	it('explains a missing DATABASE_URL or database file', () => {
		expect(() => resolveConfig(checkout())).toThrow(/DATABASE_URL is not set/);
		expect(() => resolveConfig(checkout('DATABASE_URL=local.db', false))).toThrow(
			/npm run db:push/
		);
	});
});

describe('openDatabase', () => {
	it('opens an existing database with foreign keys on', () => {
		const root = checkout('DATABASE_URL=local.db');
		const db = openDatabase(path.join(root, 'local.db'));
		expect(db.select().from(project).all()).toEqual([]);
		expect(db.all(sql`pragma foreign_keys`)).toEqual([{ foreign_keys: 1 }]);
	});

	it('refuses to create a new, empty database', () => {
		expect(() => openDatabase(path.join(checkout(), 'nope.db'))).toThrow();
	});
});
