// Shapes Hey! state for pages: plain strings and hrefs, formatted on the server
// so labels match the server's clock and time zone.
import type { HeyEntry, HeyState } from './hey';
import type { HeyRow } from '#lib/hey.ts';
import { heyHref } from '#lib/hey-href.ts';
import { localIsoDate } from '#lib/todos.ts';

export function toRow(item: HeyEntry): HeyRow {
	return {
		key: item.key,
		kind: item.kind,
		title: item.title,
		detail: item.detail,
		projectName: item.projectName,
		href: heyHref(item.target),
		read: item.read
	};
}

/** "3:30pm", "tomorrow at 8am" or "Mon, Dec 15 at 8am". */
export function formatUntil(until: Date, now = new Date()): string {
	const time = until
		.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
		.replace(':00', '')
		.replace(' ', '')
		.toLowerCase();
	const day = localIsoDate(until);
	if (day === localIsoDate(now)) return time;
	const tomorrow = new Date(now);
	tomorrow.setDate(now.getDate() + 1);
	if (day === localIsoDate(tomorrow)) return `tomorrow at ${time}`;
	const date = until.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
	return `${date} at ${time}`;
}

/** What the header's Hey! menu needs. */
export function heyMenu(state: HeyState, now = new Date(), limit = 6) {
	return {
		unread: state.unread,
		pausedUntil: state.pausedUntil ? formatUntil(state.pausedUntil, now) : null,
		preview: state.items
			.filter((i) => !i.read)
			.slice(0, limit)
			.map(toRow)
	};
}
