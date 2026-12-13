// Test helper: a fresh in-memory SQLite database with the app's schema applied.
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api';
import * as schema from './schema';

export async function createTestDb() {
	const client = new Database(':memory:');
	client.pragma('foreign_keys = ON');
	// drizzle-kit's API types don't resolve under typescript-eslint, though tsc is happy.
	/* eslint-disable @typescript-eslint/no-unsafe-assignment */
	const empty = await generateSQLiteDrizzleJson({});
	const current = await generateSQLiteDrizzleJson(schema);
	/* eslint-enable @typescript-eslint/no-unsafe-assignment */
	for (const statement of await generateSQLiteMigration(empty, current)) client.exec(statement);
	return drizzle(client, { schema });
}
