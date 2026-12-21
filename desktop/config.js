// Shared settings for the desktop launcher: where the checkout, the data and the
// logs live, and the environment the built server runs with.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const isWindows = process.platform === 'win32';

/** The Trailhead checkout (the folder that holds package.json). */
export const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Per-user data folder: database, uploads, logs and the pid file. */
export const dataDir = isWindows
	? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Trailhead')
	: path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'trailhead');

export const logDir = path.join(dataDir, 'logs');
export const pidFile = path.join(dataDir, 'trailhead.pid');
export const defaultDatabase = path.join(dataDir, 'trailhead.db');
export const defaultUploads = path.join(dataDir, 'uploads');

export const envFile = path.join(repoDir, '.env');
export const buildEntry = path.join(repoDir, 'build', 'index.js');
export const iconsDir = path.join(repoDir, 'desktop', 'icons');

/** The Tauri app window (desktop/shell), once `cargo build --release` has made it. */
export const shellDir = path.join(repoDir, 'desktop', 'shell');
export const shellBinary = path.join(
	shellDir,
	'target',
	'release',
	isWindows ? 'trailhead.exe' : 'trailhead'
);

/** Variables from the checkout's .env, without touching process.env. */
export function readDotEnv() {
	if (!existsSync(envFile)) return {};
	return parseEnv(readFileSync(envFile, 'utf8'));
}

/** Paths in .env are relative to the checkout, like the MCP server reads them. */
function fromRepo(value, fallback) {
	return value ? path.resolve(repoDir, value) : fallback;
}

export function settings() {
	const env = {
		...readDotEnv(),
		...pick(process.env, ['TRAILHEAD_PORT', 'TRAILHEAD_BROWSER', 'TRAILHEAD_WINDOW'])
	};
	const port = Number(env.TRAILHEAD_PORT) || 4280;
	const url = `http://localhost:${port}`;
	return {
		port,
		url,
		browser: env.TRAILHEAD_BROWSER || '',
		// "browser" skips the Tauri window even when it is built.
		windowMode: env.TRAILHEAD_WINDOW === 'browser' ? 'browser' : 'app',
		// WEBKIT_* lines in .env (e.g. WEBKIT_DISABLE_DMABUF_RENDERER=1) reach the app window.
		windowEnv: Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith('WEBKIT_'))),
		database: fromRepo(env.DATABASE_URL, defaultDatabase),
		uploads: fromRepo(env.UPLOADS_DIR, defaultUploads),
		// Optional settings the app reads as they are: GitHub token and online sync.
		passThrough: pick(env, ['GITHUB_TOKEN', 'SYNC_URL', 'SYNC_TOKEN', 'SYNC_INTERVAL'])
	};
}

/** Environment for `node build` (adapter-node). */
export function serverEnv(s = settings()) {
	return {
		...process.env,
		...s.passThrough,
		DATABASE_URL: s.database,
		UPLOADS_DIR: s.uploads,
		HOST: 'localhost',
		PORT: String(s.port),
		// Form posts fail adapter-node's CSRF check unless ORIGIN matches the URL we open.
		ORIGIN: s.url,
		BODY_SIZE_LIMIT: '100M',
		NODE_ENV: 'production'
	};
}

export function ensureDirs() {
	mkdirSync(logDir, { recursive: true });
}

function pick(source, keys) {
	return Object.fromEntries(keys.filter((k) => source[k]).map((k) => [k, source[k]]));
}
