// Windows tray icon: runs windows.ps1 (a Windows Forms NotifyIcon) and talks to
// it over stdin/stdout. PowerShell ships with Windows, so nothing to install.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { iconsDir } from '../config.js';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'windows.ps1');

/**
 * @param {{ items: Array<{ id: string, label?: string, separator?: boolean }>, onClick: (id: string) => void }} options
 */
export function createWindowsTray({ items, onClick }) {
	const spec = items
		.map((entry) => (entry.separator ? '-' : `${entry.id}=${entry.label.replaceAll(';', ',')}`))
		.join(';');
	const child = spawn(
		'powershell.exe',
		[
			'-NoProfile',
			'-NonInteractive',
			'-ExecutionPolicy',
			'Bypass',
			'-WindowStyle',
			'Hidden',
			'-File',
			script,
			'-Icon',
			path.join(iconsDir, 'trailhead.ico'),
			'-Items',
			spec
		],
		{ stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
	);
	child.on('error', () => {});
	child.stdin.on('error', () => {});
	createInterface({ input: child.stdout }).on('line', (line) => {
		const [command, id] = line.trim().split(' ');
		if (command === 'click' && id) onClick(id);
	});

	const send = (line) => {
		if (child.exitCode === null && child.stdin.writable) child.stdin.write(`${line}\n`);
	};
	return {
		setStatus: (text) => send(`status ${text.replaceAll('\n', ' ')}`),
		setEnabled: (id, enabled) => send(`enable ${id} ${enabled ? 1 : 0}`),
		close() {
			send('quit');
			child.stdin.end();
		}
	};
}
