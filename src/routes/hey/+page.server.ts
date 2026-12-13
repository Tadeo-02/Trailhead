import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { db } from '#lib/server/db/index.ts';
import {
	getFeed,
	getHey,
	getSettings,
	markAllRead,
	markRead,
	markUnread,
	saveSettings
} from '#lib/server/hey.ts';
import { formatUntil, toRow } from '#lib/server/hey-view.ts';
import { heyHref } from '#lib/hey-href.ts';
import { isPauseOption, parseQuietForm, pauseEnd, PAUSE_OPTIONS } from '#lib/hey.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const now = new Date();
	const state = getHey(db, now);
	const rows = state.items.map(toRow);
	return {
		unread: rows.filter((r) => !r.read),
		earlier: rows.filter((r) => r.read),
		pausedUntil: state.pausedUntil ? formatUntil(state.pausedUntil, now) : null,
		manualPause: Boolean(state.settings.pausedUntil && state.settings.pausedUntil > now),
		settings: {
			quietEnabled: state.settings.quietEnabled,
			quietStart: state.settings.quietStart,
			quietEnd: state.settings.quietEnd,
			quietWeekends: state.settings.quietWeekends
		},
		pauseOptions: PAUSE_OPTIONS
	};
};

function key(form: FormData, name = 'key'): string {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

export const actions: Actions = {
	/** Mark one notification read and go to what it's about. */
	open: async ({ request }) => {
		const k = key(await request.formData());
		const item = getFeed(db).find((i) => i.key === k);
		if (!item) redirect(303, resolve('/hey'));
		markRead(db, [item.key]);
		redirect(303, heyHref(item.target));
	},
	read: async ({ request }) => {
		const k = key(await request.formData());
		if (getFeed(db).some((i) => i.key === k)) markRead(db, [k]);
	},
	unread: async ({ request }) => {
		markUnread(db, key(await request.formData()));
	},
	readAll: () => {
		markAllRead(db);
	},
	pause: async ({ request }) => {
		const option = key(await request.formData(), 'for');
		if (!isPauseOption(option)) return fail(400, { pause: { error: 'Pick how long to pause.' } });
		saveSettings(db, { pausedUntil: pauseEnd(option, new Date(), getSettings(db)) });
	},
	resume: () => {
		saveSettings(db, { pausedUntil: null });
	},
	quiet: async ({ request }) => {
		const parsed = parseQuietForm(await request.formData());
		if (!parsed.ok) return fail(400, { quiet: { error: parsed.error, saved: false } });
		saveSettings(db, parsed.data);
		return { quiet: { error: null, saved: true } };
	}
};
