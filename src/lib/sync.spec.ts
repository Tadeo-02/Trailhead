import { describe, expect, it } from 'vitest';
import { ago, summarize } from './sync';

const now = new Date('2026-12-21T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe('ago', () => {
	it('reads like a person would say it', () => {
		expect(ago(minutesAgo(0), now)).toBe('just now');
		expect(ago(minutesAgo(5), now)).toBe('5 min ago');
		expect(ago(minutesAgo(130), now)).toBe('2 h ago');
		expect(ago(minutesAgo(60 * 24), now)).toBe('1 day ago');
	});
});

describe('summarize', () => {
	const base = { enabled: true, pending: 0, lastSyncAt: minutesAgo(3), lastError: null };

	it('says when sync is off, failing, waiting or done', () => {
		expect(summarize({ ...base, enabled: false }, now).health).toBe('off');
		expect(summarize({ ...base, lastError: 'boom' }, now).health).toBe('error');
		expect(summarize({ ...base, lastSyncAt: null }, now)).toEqual({
			health: 'pending',
			label: 'Not synced yet'
		});
		expect(summarize({ ...base, pending: 2 }, now).label).toBe(
			'Synced 3 min ago · 2 changes waiting'
		);
		expect(summarize(base, now)).toEqual({ health: 'ok', label: 'Synced 3 min ago' });
	});
});
