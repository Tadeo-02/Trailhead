// Entry point of the stdio MCP server. Run it through start.js (see AGENTS.md).
// stdout carries the protocol, so anything for humans goes to stderr.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as schema from '#lib/server/db/schema.ts';
import { createTrailheadServer } from './server.ts';

// Agents start the server from their own working folder, so paths in .env
// (DATABASE_URL=local.db, UPLOADS_DIR=uploads) are taken relative to the Trailhead checkout.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
	console.error('trailhead-mcp: DATABASE_URL is not set (add it to .env in the Trailhead folder).');
	process.exit(1);
}
const dbFile = path.resolve(root, databaseUrl);
if (!existsSync(dbFile)) {
	console.error(
		`trailhead-mcp: no database at ${dbFile}. Run \`npm run db:push\` in ${root} first.`
	);
	process.exit(1);
}

const client = new Database(dbFile, { fileMustExist: true });
client.pragma('foreign_keys = ON');
// The web app may be writing at the same time; wait for its lock instead of failing.
client.pragma('busy_timeout = 5000');
const db = drizzle(client, { schema });
const uploadsDir = path.resolve(root, process.env.UPLOADS_DIR || 'uploads');

serveStdio(() => createTrailheadServer({ db, uploadsDir }), {
	onerror: (err) => console.error('trailhead-mcp:', err)
});
