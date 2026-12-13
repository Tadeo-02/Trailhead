// `npm run desktop:install`: one-time setup of the desktop app.
//  1. Create the per-user data folder.
//  2. Copy the existing database and uploads there (from the paths in .env).
//  3. Point .env at the new place, so `npm run dev`, db:push and the MCP server
//     all keep using the same data.
//  4. Sync the schema, build (plus the Tauri app window when Rust is
//     installed), and add the app shortcut.
// Safe to run again: it never overwrites data that is already in the data folder.
import {
	copyFileSync,
	cpSync,
	existsSync,
	readdirSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import path from 'node:path';
import {
	dataDir,
	defaultDatabase,
	defaultUploads,
	ensureDirs,
	envFile,
	readDotEnv,
	repoDir,
	settings
} from './config.js';
import { installShortcut } from './shortcut.js';
import { build, buildShell, pushSchema, run, runInteractive } from './update.js';

const posix = (file) => file.replaceAll('\\', '/');

function isEmptyDir(dir) {
	return !existsSync(dir) || readdirSync(dir).length === 0;
}

/** Only relative paths (inside the checkout) move; an absolute path is a deliberate choice. */
function oldPath(value, fallback) {
	const raw = value || fallback;
	return path.isAbsolute(raw) ? null : path.resolve(repoDir, raw);
}

export function migrateData() {
	const env = readDotEnv();
	const notes = [];

	const oldDb = oldPath(env.DATABASE_URL, 'local.db');
	let database = env.DATABASE_URL && !oldDb ? env.DATABASE_URL : defaultDatabase;
	if (oldDb && existsSync(oldDb)) {
		if (existsSync(defaultDatabase)) {
			notes.push(`Kept ${defaultDatabase}; ${oldDb} was not copied over it.`);
		} else {
			copyFileSync(oldDb, defaultDatabase);
			for (const suffix of ['-wal', '-shm']) {
				if (existsSync(oldDb + suffix)) copyFileSync(oldDb + suffix, defaultDatabase + suffix);
			}
			notes.push(
				`Copied ${oldDb} to ${defaultDatabase}. The old file is untouched; delete it when you're happy.`
			);
		}
	}

	const oldUploads = oldPath(env.UPLOADS_DIR, 'uploads');
	let uploads = env.UPLOADS_DIR && !oldUploads ? env.UPLOADS_DIR : defaultUploads;
	if (oldUploads && !isEmptyDir(oldUploads)) {
		if (!isEmptyDir(defaultUploads)) {
			notes.push(`Kept ${defaultUploads}; ${oldUploads} was not copied over it.`);
		} else {
			cpSync(oldUploads, defaultUploads, { recursive: true });
			notes.push(`Copied ${oldUploads} to ${defaultUploads}.`);
		}
	}

	writeEnv({ DATABASE_URL: posix(database), UPLOADS_DIR: posix(uploads) });
	return notes;
}

/** Sets keys in .env (created from .env.example if missing), keeping every other line. */
export function writeEnv(values) {
	const example = path.join(repoDir, '.env.example');
	const source = existsSync(envFile)
		? readFileSync(envFile, 'utf8')
		: existsSync(example)
			? readFileSync(example, 'utf8')
			: '';
	const lines = source.split(/\r?\n/);
	for (const [key, value] of Object.entries(values)) {
		const line = `${key}=${value}`;
		const index = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
		if (index >= 0) lines[index] = line;
		else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, line);
	}
	writeFileSync(envFile, lines.join('\n').replace(/\n*$/, '\n'));
}

export async function install() {
	const [major] = process.versions.node.split('.').map(Number);
	if (major < 22) throw new Error(`Trailhead needs Node 22 or newer (this is ${process.version}).`);

	ensureDirs();
	console.log(`Data folder: ${dataDir}`);
	for (const note of migrateData()) console.log(note);
	console.log(`.env now points DATABASE_URL and UPLOADS_DIR at the data folder.\n`);

	console.log('Installing packages…');
	await run('npm', ['install', '--no-audit', '--no-fund']);
	console.log('\nSyncing the database schema…');
	try {
		await pushSchema();
	} catch (error) {
		if (!/confirmation/.test(error.message)) throw error;
		await runInteractive('npm', ['run', 'db:push'], { DATABASE_URL: settings().database });
	}
	console.log('\nBuilding…');
	await build();
	await buildShell();
	console.log('');
	installShortcut();
	console.log('\nDone. Open Trailhead from your app launcher (or Start Menu) from now on.');
}
