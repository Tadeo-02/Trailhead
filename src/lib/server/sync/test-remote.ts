// Test helpers: an online database kept in memory.
import { heyRead } from '../db/schema';
import type { Db } from '../todos';
import type { PulledChange, Remote } from './remote';

export function memoryRemote() {
	const rows = new Map<string, PulledChange>();
	let seq = 0;
	const state = {
		rows,
		/** The next push or pull fails with this message. */
		failNext: '' as string,
		fail() {
			if (!state.failNext) return;
			const message = state.failNext;
			state.failNext = '';
			throw new Error(message);
		}
	};
	const remote: Remote & typeof state = Object.assign(state, {
		push: (changes: Parameters<Remote['push']>[0]) =>
			Promise.resolve().then(() => {
				state.fail();
				for (const c of changes) {
					const id = `${c.table}:${c.key}`;
					const old = rows.get(id);
					if (!old || c.version > old.version) rows.set(id, { ...c, seq: ++seq });
				}
			}),
		pull: (after: number, limit: number) =>
			Promise.resolve().then(() => {
				state.fail();
				return [...rows.values()]
					.filter((r) => r.seq > after)
					.sort((a, b) => a.seq - b.seq)
					.slice(0, limit);
			})
	});
	return remote;
}

export const heyReadCount = (db: Db) => db.select().from(heyRead).all().length;
