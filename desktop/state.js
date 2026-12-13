// The pid file and the checks for "is Trailhead running?".
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pidFile, settings } from './config.js';

/** @returns {{ host?: number, server?: number, port?: number }} */
export function readPids() {
	try {
		return JSON.parse(readFileSync(pidFile, 'utf8'));
	} catch {
		return {};
	}
}

export function writePids(pids) {
	writeFileSync(pidFile, JSON.stringify(pids));
}

export function clearPids(hostPid) {
	if (readPids().host === hostPid) rmSync(pidFile, { force: true });
}

export function isAlive(pid) {
	if (!pid) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === 'EPERM';
	}
}

/** True once the server answers HTTP on its port. */
export async function isServing(url = settings().url) {
	try {
		const response = await fetch(url, {
			method: 'HEAD',
			redirect: 'manual',
			signal: AbortSignal.timeout(1500)
		});
		await response.body?.cancel();
		return true;
	} catch {
		return false;
	}
}

export async function waitFor(check, timeoutMs, stepMs = 200) {
	const end = Date.now() + timeoutMs;
	while (Date.now() < end) {
		if (await check()) return true;
		await sleep(stepMs);
	}
	return check();
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * True when `pid` is still one of ours (pid files can outlive a reboot, and the
 * number may now belong to something else). `marker` is part of its command line.
 */
export function isTrailheadProcess(pid, marker) {
	if (!isAlive(pid)) return false;
	try {
		if (process.platform === 'linux') {
			return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(marker);
		}
		if (process.platform === 'win32') {
			const result = spawnSync(
				'powershell.exe',
				[
					'-NoProfile',
					'-NonInteractive',
					'-Command',
					`(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`
				],
				{ encoding: 'utf8', windowsHide: true }
			);
			return (result.stdout || '').includes(marker);
		}
	} catch {
		return false;
	}
	return true;
}
