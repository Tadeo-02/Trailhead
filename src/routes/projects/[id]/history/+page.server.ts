import { fail } from '@sveltejs/kit';
import { GITHUB_TOKEN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { createGitHubClient } from '#lib/server/github.ts';
import {
	getHistory,
	getSource,
	isStale,
	linkRepo,
	syncHistory,
	unlinkRepo
} from '#lib/server/history.ts';
import { parseRepoForm } from '#lib/history.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

/** Periods shown before "Show older". */
const SHOWN_PERIODS = 8;

const github = () => createGitHubClient({ token: GITHUB_TOKEN || undefined });

export const load: PageServerLoad = async ({ params, url }) => {
	const source = getSource(db, params.id);
	// Catch up on its own when the copy is older than a few minutes (not after an error,
	// so a missing repo or used-up rate limit doesn't make every visit wait on GitHub).
	if (source && !source.error && isStale(source)) await syncHistory(db, params.id, github());
	const history = getHistory(db, params.id, localIsoDate());
	const all = url.searchParams.has('all');
	return {
		...history,
		periods: all ? history.periods : history.periods.slice(0, SHOWN_PERIODS),
		hidden: all ? 0 : Math.max(0, history.periods.length - SHOWN_PERIODS),
		tokenSet: Boolean(GITHUB_TOKEN),
		now: new Date()
	};
};

export const actions: Actions = {
	link: async ({ request, params }) => {
		const parsed = parseRepoForm(await request.formData());
		if (!parsed.ok) return fail(400, { errors: parsed.errors });
		linkRepo(db, params.id, parsed.data.repo);
		const result = await syncHistory(db, params.id, github());
		return { synced: result.ok };
	},
	sync: async ({ params }) => {
		const result = await syncHistory(db, params.id, github());
		return { synced: result.ok };
	},
	unlink: ({ params }) => {
		unlinkRepo(db, params.id);
	}
};
