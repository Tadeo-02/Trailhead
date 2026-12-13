// Tray icon for the background host. Returns null when there is no tray to
// show (no D-Bus session, macOS…): Trailhead still runs, it just has no icon.
import { isWindows } from '../config.js';

/**
 * @typedef {{ setStatus(text: string): void, setEnabled(id: string, enabled: boolean): void, close(): void }} Tray
 * @param {{ title: string, items: Array<{ id: string, label?: string, separator?: boolean, enabled?: boolean }>, onClick: (id: string) => void }} options
 * @returns {Promise<Tray | null>}
 */
export async function createTray(options) {
	try {
		if (isWindows) {
			const { createWindowsTray } = await import('./windows.js');
			return createWindowsTray(options);
		}
		if (process.platform === 'linux') {
			const { createLinuxTray } = await import('./linux.js');
			return createLinuxTray({ ...options, onActivate: () => options.onClick('open') });
		}
	} catch (error) {
		console.error('[trailhead] tray icon unavailable:', error);
	}
	return null;
}
