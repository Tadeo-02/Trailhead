// Entry point of the stdio MCP server. Run it through start.js (see AGENTS.md).
// stdout carries the protocol, so anything for humans goes to stderr.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { openDatabase, resolveConfig } from './config.ts';
import { createTrailheadServer } from './server.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
try {
	const { databaseFile, uploadsDir } = resolveConfig(root, process.env);
	const db = openDatabase(databaseFile);
	serveStdio(() => createTrailheadServer({ db, uploadsDir }), {
		onerror: (err) => console.error('trailhead-mcp:', err)
	});
} catch (err) {
	console.error('trailhead-mcp:', err instanceof Error ? err.message : err);
	process.exit(1);
}
