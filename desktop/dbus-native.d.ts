// @homebridge/dbus-native ships without types; this is the part the tray uses.
declare module '@homebridge/dbus-native' {
	import type { EventEmitter } from 'node:events';

	interface Message {
		destination: string;
		path: string;
		interface: string;
		member: string;
		signature?: string;
		body?: unknown[];
	}

	interface Interface {
		name: string;
		methods?: Record<string, [string, string, string[], string[]]>;
		properties?: Record<string, string>;
		signals?: Record<string, [string, string[]]>;
	}

	export interface MessageBus {
		connection: EventEmitter & { end(): void };
		signals: EventEmitter;
		exportInterface(obj: object, path: string, iface: Interface): void;
		requestName(
			name: string,
			flags: number,
			callback: (error: unknown, code?: number) => void
		): void;
		invoke(message: Message, callback: (error: unknown, ...result: unknown[]) => void): void;
		addMatch(match: string, callback: (error: unknown) => void): void;
		mangle(path: string, iface: string, member: string): string;
	}

	const dbus: { sessionBus(): MessageBus };
	export default dbus;
}
