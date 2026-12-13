// Where the MCP server finds its data. Agents start the server from their own working
// folder, so relative paths in .env (DATABASE_URL=local.db, UPLOADS_DIR=uploads) are
// taken relative to the Trailhead checkout, the same way the desktop launcher reads them.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '#lib/server/db/schema.ts';
import type { Db } from '#lib/server/todos.ts';

export interface McpConfig {
	databaseFile: string;
	uploadsDir: string;
}

/**
 * Resolve the database file and uploads folder from `env` (wins) and the checkout's .env.
 * Throws an Error with a message for the person when the database can't be found.
 */
export function resolveConfig(root: string, env: NodeJS.ProcessEnv = {}): McpConfig {
	const envFile = path.join(root, '.env');
	const fromFile = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
	const merged = { ...fromFile, ...env };
	if (!merged.DATABASE_URL)
		throw new Error('DATABASE_URL is not set (add it to .env in the Trailhead folder).');
	const databaseFile = path.resolve(root, merged.DATABASE_URL);
	if (!existsSync(databaseFile))
		throw new Error(`No database at ${databaseFile}. Run \`npm run db:push\` in ${root} first.`);
	return { databaseFile, uploadsDir: path.resolve(root, merged.UPLOADS_DIR || 'uploads') };
}

/** Open the app's existing SQLite database, ready for concurrent use with the web app. */
export function openDatabase(file: string): Db {
	const client = new Database(file, { fileMustExist: true });
	client.pragma('foreign_keys = ON');
	// The web app may be writing at the same time; wait for its lock instead of failing.
	client.pragma('busy_timeout = 5000');
	return drizzle(client, { schema });
}
