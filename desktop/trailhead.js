#!/usr/bin/env node
// Trailhead desktop launcher. The app shortcut runs `trailhead.js open`.
//
//   open       start Trailhead in the background if needed, then open its window (default)
//   start      start it in the background without opening a window
//   stop       stop the server and remove the tray icon
//   restart    stop, then start again
//   status     say whether it is running
//   update     pull main, install, migrate the database, rebuild, restart if it was running
//   install    first-time setup: data folder, database move, build, app shortcut
//   window     build (or rebuild) the Tauri app window in desktop/shell
//   uninstall  remove the app shortcut (your data stays)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { buildEntry, dataDir, logDir, repoDir, settings } from './config.js';
import { clearPids, isServing, isTrailheadProcess, readPids, waitFor } from './state.js';
import { notify, openWindow } from './window.js';

const HOST_MARKER = 'trailhead.js';
const SERVER_MARKER = path.join('build', 'index.js');

function startHost() {
	const child = spawn(process.execPath, [path.join(repoDir, 'desktop', 'trailhead.js'), 'serve'], {
		cwd: repoDir,
		detached: true,
		stdio: 'ignore',
		windowsHide: true
	});
	child.unref();
}

function hostRunning() {
	const { host } = readPids();
	return host && host !== process.pid && isTrailheadProcess(host, HOST_MARKER) ? host : null;
}

/** Starts the background host if needed; resolves true once the server answers. */
async function ensureRunning() {
	const { url } = settings();
	if (await isServing(url)) return true;
	if (!existsSync(buildEntry)) {
		throw new Error(
			'Trailhead is not built yet. Run `npm run desktop:install` in the Trailhead folder.'
		);
	}
	if (!hostRunning()) startHost();
	if (await waitFor(() => isServing(url), 45_000, 250)) return true;
	throw new Error(`Trailhead did not start. See the log in ${logDir}`);
}

async function stop({ quiet = false } = {}) {
	const { host, server } = readPids();
	let stopped = false;
	if (host && isTrailheadProcess(host, HOST_MARKER)) {
		// The host stops its server on SIGTERM (on Windows this is a hard kill,
		// so the server is stopped below as well).
		process.kill(host, 'SIGTERM');
		await waitFor(() => !isTrailheadProcess(host, HOST_MARKER), 10_000);
		stopped = true;
	}
	if (server && isTrailheadProcess(server, SERVER_MARKER)) {
		process.kill(server, 'SIGTERM');
		await waitFor(() => !isTrailheadProcess(server, SERVER_MARKER), 5000);
		stopped = true;
	}
	if (host) clearPids(host);
	if (!quiet) console.log(stopped ? 'Trailhead stopped.' : 'Trailhead was not running.');
	return stopped;
}

async function main() {
	const [command = 'open', ...rest] = process.argv.slice(2);
	const config = settings();
	const { url } = config;

	switch (command) {
		case 'open':
			try {
				await ensureRunning();
				openWindow(url, config);
			} catch (error) {
				console.error(error.message);
				notify('Trailhead could not start', error.message);
				process.exitCode = 1;
			}
			return;
		case 'start':
			await ensureRunning();
			console.log(`Trailhead is running at ${url}`);
			return;
		case 'stop':
			await stop();
			return;
		case 'restart':
			await stop({ quiet: true });
			await ensureRunning();
			console.log(`Trailhead restarted at ${url}`);
			return;
		case 'status': {
			const running = await isServing(url);
			console.log(running ? `Running at ${url}` : 'Not running');
			console.log(`Data: ${dataDir}`);
			return;
		}
		case 'update': {
			const { runUpdate } = await import('./update.js');
			const wasRunning = await stop({ quiet: true });
			await runUpdate();
			if (wasRunning) {
				await ensureRunning();
				console.log(`Trailhead restarted at ${url}`);
			}
			return;
		}
		case 'install': {
			await stop({ quiet: true });
			const { install } = await import('./install.js');
			await install();
			await ensureRunning();
			openWindow(url, config);
			return;
		}
		case 'window': {
			const { buildShell } = await import('./update.js');
			await buildShell({ required: true });
			return;
		}
		case 'uninstall': {
			await stop({ quiet: true });
			const { removeShortcut } = await import('./shortcut.js');
			removeShortcut();
			console.log(`Your data is still in ${dataDir}`);
			return;
		}
		case 'shortcut': {
			// Internal: (re)write the app shortcut; `npm run update` runs this after pulling.
			const { installShortcut } = await import('./shortcut.js');
			installShortcut();
			return;
		}
		case 'serve': {
			// Internal: the background host (see host.js).
			const after = rest.indexOf('--after');
			const { runHost } = await import('./host.js');
			await runHost({ afterPid: after >= 0 ? Number(rest[after + 1]) : undefined });
			return;
		}
		default:
			console.error(`Unknown command "${command}". See the top of desktop/trailhead.js.`);
			process.exitCode = 1;
	}
}

main().catch((error) => {
	console.error(error.message ?? error);
	process.exit(1);
});
