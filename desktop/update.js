// `npm run update`: pull main, install packages, back up and migrate the
// database, rebuild (the web app and the Tauri app window), and refresh the
// app shortcut. Used by the CLI and by the
// tray's Update entry (which passes a log function instead of a terminal).
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dataDir, isWindows, repoDir, settings, shellBinary, shellDir } from './config.js';

const BACKUPS_KEPT = 5;

/**
 * Runs a command in the checkout. With `log`, output goes there; without it,
 * output goes to the terminal. Resolves with the output text.
 */
export function run(command, args, { log, env, check } = {}) {
	return new Promise((resolve, reject) => {
		log?.(`$ ${command} ${args.join(' ')}`);
		const child = spawn(command, args, {
			cwd: repoDir,
			env: { ...process.env, ...env },
			// npm is npm.cmd on Windows, which needs a shell since Node 20.12.
			shell: isWindows && command === 'npm',
			stdio: ['ignore', 'pipe', 'pipe'],
			windowsHide: true
		});
		let output = '';
		const collect = (stream, write) =>
			stream.on('data', (chunk) => {
				output += chunk;
				write(chunk);
			});
		collect(child.stdout, (chunk) =>
			log ? log(String(chunk).trimEnd()) : process.stdout.write(chunk)
		);
		collect(child.stderr, (chunk) =>
			log ? log(String(chunk).trimEnd()) : process.stderr.write(chunk)
		);
		child.on('error', reject);
		child.on('close', (code) => {
			const failed = code !== 0 || (check && !check(output));
			if (!failed) return resolve(output);
			const error = new Error(`${command} ${args.join(' ')} failed (exit code ${code})`);
			error.output = output;
			reject(error);
		});
	});
}

export function runInteractive(command, args, env = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd: repoDir,
			env: { ...process.env, ...env },
			shell: isWindows && command === 'npm',
			stdio: 'inherit'
		});
		child.on('error', reject);
		child.on('close', (code) =>
			code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} failed`))
		);
	});
}

export async function currentBranch() {
	return (await run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { log: () => {} })).trim();
}

/** Copies the database into <data>/backups, keeping the newest few. */
export function backupDatabase(database, log = console.log) {
	if (!existsSync(database)) return null;
	const dir = path.join(dataDir, 'backups');
	mkdirSync(dir, { recursive: true });
	const stamp = new Date().toISOString().replaceAll(':', '-').slice(0, 19);
	const target = path.join(dir, `trailhead-${stamp}.db`);
	copyFileSync(database, target);
	for (const suffix of ['-wal', '-shm']) {
		if (existsSync(database + suffix)) copyFileSync(database + suffix, target + suffix);
	}
	const old = readdirSync(dir)
		.filter((name) => /^trailhead-.*\.db$/.test(name))
		.sort()
		.slice(0, -BACKUPS_KEPT);
	for (const name of old) {
		for (const suffix of ['', '-wal', '-shm'])
			rmSync(path.join(dir, name + suffix), { force: true });
	}
	log(`Backed up the database to ${target}`);
	return target;
}

/** Applies schema changes without prompting; fails (instead of asking) on data loss. */
export async function pushSchema({ log } = {}) {
	const { database } = settings();
	await run('npm', ['exec', '--', 'drizzle-kit', 'push', '--config', 'desktop/drizzle.config.ts'], {
		log,
		env: { DATABASE_URL: database },
		// drizzle-kit exits 0 even when it stops at a prompt, so look for its success lines.
		check: (output) => /Changes applied|No changes detected/.test(output)
	}).catch((error) => {
		if (!/TTY|prompt/i.test(error.output ?? '')) throw error;
		throw new Error(
			'The database change needs a confirmation. Run `npm run db:push` in a terminal in the Trailhead folder, then update again.'
		);
	});
}

export async function build({ log } = {}) {
	await run('npm', ['run', 'build'], { log, env: { DATABASE_URL: settings().database } });
}

/**
 * Finds cargo (Rust's build tool): on PATH, or where rustup puts it, since a
 * launcher started from the desktop may not have ~/.cargo/bin on its PATH.
 */
export function findCargo() {
	const name = isWindows ? 'cargo.exe' : 'cargo';
	const dirs = [
		...(process.env.PATH || '').split(path.delimiter).filter(Boolean),
		path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'bin')
	];
	for (const dir of dirs) {
		const file = path.join(dir, name);
		if (existsSync(file)) return file;
	}
	return null;
}

/**
 * Builds the Tauri app window (desktop/shell) with `cargo build --release`.
 * The first build takes a few minutes; later ones only rebuild what changed.
 * Without `required`, a missing Rust toolchain or a failed build only warns:
 * Trailhead then keeps opening in a browser window.
 */
export async function buildShell({ log, required = false } = {}) {
	const say = log ?? ((line) => console.log(`\n${line}`));
	const cargo = findCargo();
	if (!cargo) {
		const message =
			'Rust is not installed, so the app window was not built (Trailhead opens in a browser window instead). See "App window" in the README.';
		if (required) throw new Error(message);
		say(message);
		return false;
	}
	// Windows can't replace a running .exe, but it can rename it: move the old
	// one aside so an open Trailhead window doesn't block the build.
	if (isWindows && existsSync(shellBinary)) {
		try {
			rmSync(`${shellBinary}.old`, { force: true });
			renameSync(shellBinary, `${shellBinary}.old`);
		} catch {
			// cargo will report it if the file really is in the way
		}
	}
	say('Building the app window (the first time takes a few minutes)…');
	try {
		await run(cargo, ['build', '--release', '--manifest-path', path.join(shellDir, 'Cargo.toml')], {
			log
		});
		return true;
	} catch (error) {
		if (isWindows && !existsSync(shellBinary) && existsSync(`${shellBinary}.old`)) {
			renameSync(`${shellBinary}.old`, shellBinary);
		}
		if (required) throw error;
		say(
			`The app window did not build (${error.message}); Trailhead keeps using the previous one or a browser window. Run \`npm run desktop:window\` to see why.`
		);
		return false;
	}
}

/**
 * The whole update. The server must be stopped first (Windows locks the
 * better-sqlite3 binary while it runs).
 */
export async function runUpdate({ log } = {}) {
	const say = log ?? ((line) => console.log(`\n${line}`));
	const branch = await currentBranch();
	if (branch !== 'main') {
		throw new Error(
			`Trailhead updates from main, but this checkout is on "${branch}". Run \`git switch main\` first.`
		);
	}
	// npm install can rewrite package-lock.json; it would block the pull, and it's generated anyway.
	await run('git', ['checkout', '--', 'package-lock.json'], { log: () => {} });
	say('Pulling the latest main…');
	await run('git', ['pull', '--ff-only', 'origin', 'main'], { log });
	say('Installing packages…');
	await run('npm', ['install', '--no-audit', '--no-fund'], { log });
	say('Updating the database…');
	backupDatabase(settings().database, say);
	try {
		await pushSchema({ log });
	} catch (error) {
		// In a terminal we can ask: fall back to the normal, confirming db:push.
		if (log || !/confirmation/.test(error.message)) throw error;
		await runInteractive('npm', ['run', 'db:push'], { DATABASE_URL: settings().database });
		await pushSchema({ log }); // confirms nothing is left (e.g. the prompt was declined)
	}
	say('Building…');
	await build({ log });
	await buildShell({ log });
	// A fresh process, so a shortcut change that came with the pull is used.
	await run(process.execPath, [path.join(repoDir, 'desktop', 'trailhead.js'), 'shortcut'], { log });
	say('Update finished.');
}
