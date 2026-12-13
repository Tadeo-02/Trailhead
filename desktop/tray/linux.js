// Linux tray icon over D-Bus: a StatusNotifierItem with a com.canonical.dbusmenu
// menu. Waybar (Omarchy), KDE and most panels with a tray speak this protocol.
// Pure JavaScript, so there is no GTK or libappindicator dependency.
import { EventEmitter } from 'node:events';
import path from 'node:path';
import dbus from '@homebridge/dbus-native';
import { iconsDir } from '../config.js';
import { decodePng, toArgb } from '../png.js';

const ITEM_PATH = '/StatusNotifierItem';
const MENU_PATH = '/MenuBar';
const WATCHER = 'org.kde.StatusNotifierWatcher';

/**
 * @param {{ title: string, items: Array<{ id: string, label?: string, separator?: boolean, enabled?: boolean }>, onClick: (id: string) => void, onActivate: () => void }} options
 */
export function createLinuxTray({ title, items, onClick, onActivate }) {
	if (!process.env.DBUS_SESSION_BUS_ADDRESS) return null;

	const bus = dbus.sessionBus();
	bus.connection.on('error', () => {});
	const busName = `org.kde.StatusNotifierItem-${process.pid}-1`;

	const pixmaps = [22, 32, 48].map((size) => {
		const png = decodePng(path.join(iconsDir, `trailhead-${size}.png`));
		return [png.width, png.height, toArgb(png)];
	});

	let tooltip = title;
	const item = Object.assign(new EventEmitter(), {
		Category: 'ApplicationStatus',
		Id: 'trailhead',
		Title: title,
		Status: 'Active',
		WindowId: 0,
		IconName: '',
		IconThemePath: '',
		IconPixmap: pixmaps,
		OverlayIconName: '',
		OverlayIconPixmap: [],
		AttentionIconName: '',
		AttentionIconPixmap: [],
		AttentionMovieName: '',
		ItemIsMenu: false,
		Menu: MENU_PATH,
		Activate: () => onActivate(),
		SecondaryActivate: () => onActivate(),
		ContextMenu: () => {},
		Scroll: () => {}
	});
	// A getter (not a value) so Properties.Get always returns the current text.
	Object.defineProperty(item, 'ToolTip', { get: () => ['', [], title, tooltip] });
	bus.exportInterface(item, ITEM_PATH, {
		name: 'org.kde.StatusNotifierItem',
		methods: {
			Activate: ['ii', '', ['x', 'y'], []],
			SecondaryActivate: ['ii', '', ['x', 'y'], []],
			ContextMenu: ['ii', '', ['x', 'y'], []],
			Scroll: ['is', '', ['delta', 'orientation'], []]
		},
		properties: {
			Category: 's',
			Id: 's',
			Title: 's',
			Status: 's',
			WindowId: 'i',
			IconName: 's',
			IconThemePath: 's',
			IconPixmap: 'a(iiay)',
			OverlayIconName: 's',
			OverlayIconPixmap: 'a(iiay)',
			AttentionIconName: 's',
			AttentionIconPixmap: 'a(iiay)',
			AttentionMovieName: 's',
			ToolTip: '(sa(iiay)ss)',
			ItemIsMenu: 'b',
			Menu: 'o'
		},
		signals: {
			NewTitle: ['', []],
			NewIcon: ['', []],
			NewToolTip: ['', []],
			NewStatus: ['s', ['status']]
		}
	});

	// Menu ids: 0 is the root, entries are numbered from 1 in order.
	const entries = items.map((entry, index) => ({ ...entry, menuId: index + 1 }));
	let revision = 1;

	const props = (entry) => {
		if (entry.separator) return [['type', ['s', 'separator']]];
		return [
			['label', ['s', entry.label]],
			['enabled', ['b', entry.enabled !== false]],
			['visible', ['b', true]]
		];
	};
	const node = (entry) => [entry.menuId, props(entry), []];
	const layout = () => [
		0,
		[['children-display', ['s', 'submenu']]],
		entries.map((entry) => ['(ia{sv}av)', node(entry)])
	];
	const byMenuId = (id) => entries.find((entry) => entry.menuId === id);

	const menu = Object.assign(new EventEmitter(), {
		Version: 3,
		TextDirection: 'ltr',
		Status: 'normal',
		IconThemePath: [],
		GetLayout: (parentId) => {
			if (parentId === 0) return [revision, layout()];
			const entry = byMenuId(parentId);
			return [revision, entry ? node(entry) : [parentId, [], []]];
		},
		GetGroupProperties: (ids) => {
			const wanted = ids.length ? ids.map(byMenuId).filter(Boolean) : entries;
			return wanted.map((entry) => [entry.menuId, props(entry)]);
		},
		GetProperty: (id, name) => {
			const found = byMenuId(id) && props(byMenuId(id)).find(([key]) => key === name);
			return found ? found[1] : ['s', ''];
		},
		Event: (id, eventId) => {
			const entry = byMenuId(id);
			if (eventId === 'clicked' && entry && !entry.separator && entry.enabled !== false) {
				setImmediate(() => onClick(entry.id));
			}
		},
		EventGroup: (events) => {
			for (const [id, eventId] of events) menu.Event(id, eventId);
			return [];
		},
		AboutToShow: () => false,
		AboutToShowGroup: () => [[], []]
	});
	bus.exportInterface(menu, MENU_PATH, {
		name: 'com.canonical.dbusmenu',
		methods: {
			GetLayout: ['iias', 'u(ia{sv}av)', ['parentId', 'recursionDepth', 'propertyNames'], []],
			GetGroupProperties: ['aias', 'a(ia{sv})', ['ids', 'propertyNames'], []],
			GetProperty: ['is', 'v', ['id', 'name'], []],
			Event: ['isvu', '', ['id', 'eventId', 'data', 'timestamp'], []],
			EventGroup: ['a(isvu)', 'ai', ['events'], []],
			AboutToShow: ['i', 'b', ['id'], []],
			AboutToShowGroup: ['ai', 'aiai', ['ids'], []]
		},
		properties: {
			Version: 'u',
			TextDirection: 's',
			Status: 's',
			IconThemePath: 'as'
		},
		signals: {
			LayoutUpdated: ['ui', ['revision', 'parent']],
			ItemsPropertiesUpdated: ['a(ia{sv})a(ias)', ['updatedProps', 'removedProps']]
		}
	});

	const register = () =>
		bus.invoke(
			{
				destination: WATCHER,
				path: '/StatusNotifierWatcher',
				interface: WATCHER,
				member: 'RegisterStatusNotifierItem',
				signature: 's',
				body: [busName]
			},
			() => {}
		);

	bus.requestName(busName, 0x4, () => register());

	// Panels restart (and Waybar reloads its config): register again when a
	// new watcher shows up.
	const match = `type='signal',sender='org.freedesktop.DBus',interface='org.freedesktop.DBus',member='NameOwnerChanged',arg0='${WATCHER}'`;
	bus.addMatch(match, () => {});
	const key = bus.mangle('/org/freedesktop/DBus', 'org.freedesktop.DBus', 'NameOwnerChanged');
	bus.signals.on(key, ([name, , newOwner]) => {
		if (name === WATCHER && newOwner) register();
	});

	return {
		setStatus(text) {
			tooltip = text;
			const status = entries.find((entry) => entry.id === 'status');
			if (status) status.label = text;
			revision++;
			menu.emit('LayoutUpdated', revision, 0);
			item.emit('NewToolTip');
		},
		setEnabled(id, enabled) {
			const entry = entries.find((e) => e.id === id);
			if (!entry || entry.enabled === enabled) return;
			entry.enabled = enabled;
			revision++;
			menu.emit('LayoutUpdated', revision, 0);
		},
		close() {
			try {
				bus.connection.end();
			} catch {
				// already closed
			}
		}
	};
}
