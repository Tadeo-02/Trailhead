// App-menu shortcut: a .desktop file on Linux, a Start Menu shortcut on Windows.
// Both run `node desktop/trailhead.js open` with the Node that ran the installer,
// so `npm run update` rewrites them to keep that path current.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dataDir, iconsDir, isWindows, repoDir } from './config.js';

const cli = path.join(repoDir, 'desktop', 'trailhead.js');

function linuxDesktopFile() {
	const base = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
	return path.join(base, 'applications', 'trailhead.desktop');
}

function windowsShortcut() {
	const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
	return path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Trailhead.lnk');
}

/** Quotes one argument for a .desktop Exec line. */
function desktopArg(value) {
	const quoted = `"${value.replace(/(["`$\\])/g, '\\$1')}"`;
	// The spec unescapes backslashes once more before splitting, and % starts a field code.
	return quoted.replaceAll('\\', '\\\\').replaceAll('%', '%%');
}

function installLinux() {
	const file = linuxDesktopFile();
	mkdirSync(path.dirname(file), { recursive: true });
	const exec = (command) => `${desktopArg(process.execPath)} ${desktopArg(cli)} ${command}`;
	writeFileSync(
		file,
		[
			'[Desktop Entry]',
			'Type=Application',
			'Name=Trailhead',
			'GenericName=Project manager',
			'Comment=Your projects, to-dos, docs and schedule',
			`Exec=${exec('open')}`,
			`Icon=${path.join(iconsDir, 'trailhead-256.png')}`,
			'Terminal=false',
			'Categories=Office;ProjectManagement;',
			'StartupNotify=false',
			// The app window's class (X11) and app id (Wayland): lets docks and
			// Hyprland match the window to this entry and its icon.
			'StartupWMClass=trailhead',
			'Actions=Restart;Quit;',
			'',
			'[Desktop Action Restart]',
			'Name=Restart Trailhead',
			`Exec=${exec('restart')}`,
			'',
			'[Desktop Action Quit]',
			'Name=Quit Trailhead',
			`Exec=${exec('stop')}`,
			''
		].join('\n')
	);
	spawnSync('update-desktop-database', [path.dirname(file)], { stdio: 'ignore' });
	return file;
}

function installWindows() {
	// wscript runs node with a hidden window, so clicking the shortcut never flashes a console.
	const vbs = path.join(dataDir, 'trailhead.vbs');
	const quote = (value) => `""${value}""`;
	writeFileSync(
		vbs,
		[
			"' Written by desktop/shortcut.js: starts Trailhead without a console window.",
			'Dim action',
			'action = "open"',
			'If WScript.Arguments.Count > 0 Then action = WScript.Arguments(0)',
			`CreateObject("WScript.Shell").Run "${quote(process.execPath)} ${quote(cli)} " & action, 0, False`,
			''
		].join('\r\n')
	);
	const lnk = windowsShortcut();
	const script = [
		'$shell = New-Object -ComObject WScript.Shell',
		'$link = $shell.CreateShortcut($env:TH_LNK)',
		'$link.TargetPath = Join-Path $env:SystemRoot "System32\\wscript.exe"',
		"$link.Arguments = '\"' + $env:TH_VBS + '\" open'",
		'$link.WorkingDirectory = $env:TH_REPO',
		'$link.IconLocation = $env:TH_ICON + ",0"',
		'$link.Description = "Trailhead"',
		'$link.Save()'
	].join('; ');
	const result = spawnSync(
		'powershell.exe',
		['-NoProfile', '-NonInteractive', '-Command', script],
		{
			env: {
				...process.env,
				TH_LNK: lnk,
				TH_VBS: vbs,
				TH_REPO: repoDir,
				TH_ICON: path.join(iconsDir, 'trailhead.ico')
			},
			windowsHide: true,
			encoding: 'utf8'
		}
	);
	if (result.status !== 0)
		throw new Error(`Could not create ${lnk}: ${result.stderr || result.error}`);
	return lnk;
}

export function installShortcut({ log = console.log } = {}) {
	mkdirSync(dataDir, { recursive: true });
	if (isWindows) {
		log(`Start Menu shortcut: ${installWindows()}`);
	} else if (process.platform === 'linux') {
		log(`App launcher entry: ${installLinux()}`);
	} else {
		log('No app shortcut for this platform; use `npm run app` instead.');
	}
}

export function removeShortcut({ log = console.log } = {}) {
	const files = isWindows
		? [windowsShortcut(), path.join(dataDir, 'trailhead.vbs')]
		: [linuxDesktopFile()];
	for (const file of files) {
		if (existsSync(file)) {
			rmSync(file);
			log(`Removed ${file}`);
		}
	}
}
