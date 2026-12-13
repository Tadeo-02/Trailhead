// Opens Trailhead in its own window. In order of preference:
//  1. the Tauri app window (desktop/shell), when it has been built;
//  2. a Chromium-family browser in app mode (no tabs or address bar);
//  3. the default browser.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { isWindows, shellBinary } from './config.js';

const LINUX_BROWSERS = [
	'chromium',
	'google-chrome-stable',
	'google-chrome',
	'brave',
	'brave-browser',
	'microsoft-edge-stable',
	'vivaldi-stable',
	'chromium-browser',
	'helium-browser'
];

function windowsBrowsers() {
	const roots = [
		process.env['ProgramFiles(x86)'],
		process.env.ProgramFiles,
		process.env.LOCALAPPDATA
	].filter(Boolean);
	const relative = [
		'Microsoft\\Edge\\Application\\msedge.exe',
		'Google\\Chrome\\Application\\chrome.exe',
		'BraveSoftware\\Brave-Browser\\Application\\brave.exe'
	];
	return roots.flatMap((root) => relative.map((file) => path.join(root, file)));
}

function onPath(command) {
	for (const dir of (process.env.PATH || '').split(path.delimiter)) {
		const file = path.join(dir, command);
		if (dir && existsSync(file)) return file;
	}
	return null;
}

/** The browser to use: TRAILHEAD_BROWSER, else the first Chromium-family one found. */
export function findBrowser(preferred) {
	if (preferred) return preferred;
	if (isWindows) return windowsBrowsers().find((file) => existsSync(file)) ?? null;
	for (const name of LINUX_BROWSERS) {
		const file = onPath(name);
		if (file) return file;
	}
	return null;
}

function detached(command, args, env = {}) {
	const child = spawn(command, args, {
		detached: true,
		stdio: 'ignore',
		windowsHide: false,
		env: { ...process.env, ...env }
	});
	child.on('error', () => {});
	child.unref();
}

/**
 * Opens the Trailhead window. Takes `settings()`: `browser` picks the fallback
 * browser, `windowMode` "browser" skips the app window, `windowEnv` is extra
 * environment for it.
 */
export function openWindow(url, { browser: preferred = '', windowMode = 'app', windowEnv } = {}) {
	if (windowMode !== 'browser' && existsSync(shellBinary)) {
		// The app window itself makes sure only one copy is open (it focuses the
		// existing window instead), so it's fine to start it on every click.
		detached(shellBinary, [url], windowEnv);
		return;
	}
	const browser = findBrowser(preferred);
	if (browser) {
		detached(browser, [`--app=${url}`]);
	} else if (isWindows) {
		detached('explorer.exe', [url]);
	} else {
		detached('xdg-open', [url]);
	}
}

/** Opens a folder in the file manager. */
export function openFolder(dir) {
	detached(isWindows ? 'explorer.exe' : 'xdg-open', [dir]);
}

/** Best-effort desktop notification, used when the launcher has no window to show. */
export function notify(title, message) {
	try {
		if (isWindows) {
			const script =
				'Add-Type -AssemblyName PresentationFramework;' +
				`[System.Windows.MessageBox]::Show($env:TH_MSG, $env:TH_TITLE) | Out-Null`;
			const child = spawn('powershell.exe', ['-NoProfile', '-Command', script], {
				env: { ...process.env, TH_MSG: message, TH_TITLE: title },
				detached: true,
				stdio: 'ignore',
				windowsHide: true
			});
			child.on('error', () => {});
			child.unref();
		} else {
			detached('notify-send', ['--app-name=Trailhead', title, message]);
		}
	} catch {
		// Nothing else we can do without a window.
	}
}
