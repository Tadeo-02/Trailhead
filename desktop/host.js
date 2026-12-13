// The background host: keeps the built server (`node build`) running, shows
// the tray icon, and handles its menu. Started detached by `trailhead.js`, so
// closing the app window leaves it running; Quit stops everything.
import { spawn } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, openSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';
import { buildEntry, ensureDirs, logDir, repoDir, serverEnv, settings } from './config.js';
import { clearPids, isAlive, isServing, readPids, sleep, waitFor, writePids } from './state.js';
import { createTray } from './tray/index.js';
import { runUpdate } from './update.js';
import { notify, openFolder, openWindow } from './window.js';

const LOG_LIMIT = 5 * 1024 * 1024;
const logFile = path.join(logDir, 'trailhead.log');

function rotateLog() {
	try {
		if (statSync(logFile).size > LOG_LIMIT) renameSync(logFile, `${logFile}.old`);
	} catch {
		// no log yet
	}
}

function log(message) {
	const stamp = new Date().toISOString();
	try {
		appendFileSync(logFile, `${stamp} [trailhead] ${message}\n`);
	} catch {
		// the log is best-effort
	}
}

export async function runHost({ afterPid } = {}) {
	ensureDirs();
	rotateLog();

	// After Restart/Update the old host hands over to us: wait until it is gone.
	if (afterPid) await waitFor(() => !isAlive(afterPid), 20_000);

	const existing = readPids();
	if (existing.host && existing.host !== process.pid && isAlive(existing.host)) {
		log(`another host is running (pid ${existing.host}); exiting`);
		return;
	}

	const config = settings();
	let server = null;
	let stopping = false;
	let busy = false;
	let crashes = [];
	let tray = null;

	const status = (text) => {
		log(text);
		tray?.setStatus(text);
	};
	const save = () => writePids({ host: process.pid, server: server?.pid, port: config.port });

	async function startServer() {
		if (!existsSync(buildEntry)) {
			status('Not built yet: run npm run update');
			return false;
		}
		if (await isServing(config.url)) {
			status(`Port ${config.port} is taken by another program`);
			return false;
		}
		stopping = false;
		const out = openSync(logFile, 'a');
		server = spawn(process.execPath, [buildEntry], {
			cwd: repoDir,
			env: serverEnv(config),
			stdio: ['ignore', out, out],
			windowsHide: true
		});
		closeSync(out);
		save();
		const child = server;
		child.on('exit', (code, signal) => {
			if (server === child) server = null;
			save();
			if (stopping) return;
			log(`server exited (code ${code}, signal ${signal})`);
			const now = Date.now();
			crashes = [...crashes.filter((t) => now - t < 60_000), now];
			if (crashes.length >= 3) {
				status('Stopped after repeated crashes: see the log');
				notify('Trailhead stopped', `The server keeps crashing. See ${logFile}`);
			} else {
				status('Restarting after a crash…');
				setTimeout(() => startServer(), 1000);
			}
		});
		const up = await waitFor(() => isServing(config.url), 30_000);
		if (server === child)
			status(up ? `Running at ${config.url}` : 'Server did not start: see the log');
		return up;
	}

	async function stopServer() {
		stopping = true;
		const child = server;
		if (!child || child.exitCode !== null) return;
		const exited = new Promise((resolve) => child.once('exit', resolve));
		child.kill('SIGTERM');
		const done = await Promise.race([exited.then(() => true), sleep(5000).then(() => false)]);
		if (!done) {
			child.kill('SIGKILL');
			await exited;
		}
	}

	/** Replaces this host with a fresh one (new code after an update). */
	function relaunch() {
		const child = spawn(
			process.execPath,
			[path.join(repoDir, 'desktop', 'trailhead.js'), 'serve', '--after', String(process.pid)],
			{ cwd: repoDir, detached: true, stdio: 'ignore', windowsHide: true }
		);
		child.unref();
		tray?.close();
		process.exit(0);
	}

	async function shutdown() {
		status('Quitting');
		await stopServer();
		tray?.close();
		clearPids(process.pid);
		// Give the tray a moment to take its icon down.
		setTimeout(() => process.exit(0), 300);
	}

	async function guarded(task) {
		if (busy) return;
		busy = true;
		for (const id of ['restart', 'update']) tray?.setEnabled(id, false);
		try {
			await task();
		} finally {
			busy = false;
			for (const id of ['restart', 'update']) tray?.setEnabled(id, true);
		}
	}

	async function update() {
		status('Updating…');
		await stopServer();
		try {
			await runUpdate({ log });
		} catch (error) {
			log(`update failed: ${error.stack ?? error}`);
			notify('Trailhead update failed', `${error.message}\n\nDetails: ${logFile}`);
			crashes = [];
			await startServer();
			if (server) status(`Update failed · running at ${config.url}`);
			return;
		}
		log('update finished; relaunching');
		relaunch();
	}

	const onClick = (id) => {
		if (id === 'open') openWindow(config.url, config.browser);
		else if (id === 'restart')
			guarded(async () => {
				status('Restarting…');
				await stopServer();
				crashes = [];
				await startServer();
			});
		else if (id === 'update') guarded(update);
		else if (id === 'logs') openFolder(logDir);
		else if (id === 'quit') shutdown();
	};

	tray = await createTray({
		title: 'Trailhead',
		items: [
			{ id: 'status', label: 'Starting…', enabled: false },
			{ id: 'sep1', separator: true },
			{ id: 'open', label: 'Open Trailhead' },
			{ id: 'restart', label: 'Restart server' },
			{ id: 'update', label: 'Update' },
			{ id: 'logs', label: 'Show logs' },
			{ id: 'sep2', separator: true },
			{ id: 'quit', label: 'Quit Trailhead' }
		],
		onClick
	});
	log(tray ? 'tray icon ready' : 'no tray available; running without an icon');

	for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => shutdown());

	save();
	await startServer();
}
