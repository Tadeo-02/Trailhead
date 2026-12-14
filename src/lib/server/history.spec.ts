import { beforeEach, describe, expect, it } from 'vitest';
import { historyCommit, historyPull, historyRelease, project } from './db/schema';
import { createTestDb } from './db/test-db';
import type { GitHubClient } from './github';
import { GitHubError } from './github';
import {
	getEntries,
	getHistory,
	getSource,
	isStale,
	linkRepo,
	syncHistory,
	unlinkRepo
} from './history';
import type { Db } from './todos';
import type { CommitInput, PullInput, ReleaseInput } from '#lib/history.ts';

const commit = (sha: string, parents: string[], message: string, at: string): CommitInput => ({
	sha,
	parents,
	message,
	author: 'dev',
	url: `u/${sha}`,
	committedAt: at
});

/** A GitHub stand-in whose answers the test sets, recording what it was asked. */
function fakeGitHub() {
	const state = {
		branch: 'main',
		pulls: [] as PullInput[],
		commits: [] as CommitInput[],
		releases: [] as ReleaseInput[],
		fail: null as Error | null,
		beforeAnswer: () => {},
		asked: [] as { since: Date | null; known: number }[]
	};
	const client: GitHubClient = {
		defaultBranch: () => (state.fail ? Promise.reject(state.fail) : Promise.resolve(state.branch)),
		mergedPulls: (_repo, _branch, { since }) => {
			state.asked.push({ since, known: -1 });
			state.beforeAnswer();
			return Promise.resolve(state.pulls);
		},
		commits: (_repo, _branch, { known }) => {
			state.asked.push({ since: null, known: known.size });
			return Promise.resolve(state.commits);
		},
		releases: () => Promise.resolve(state.releases)
	};
	return { state, client };
}

describe('version history data layer', () => {
	let db: Db;
	let projectId: string;
	const now = new Date('2026-12-14T12:00:00Z');

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'App' }).returning().get().id;
	});

	it('needs a linked repository to sync', async () => {
		const { client } = fakeGitHub();
		expect(await syncHistory(db, projectId, client)).toEqual({
			ok: false,
			error: 'Link a GitHub repository first.'
		});
		expect(getHistory(db, projectId, '2026-12-14')).toEqual({
			source: null,
			periods: [],
			total: 0
		});
	});

	it('syncs pull requests, commits and releases, then only what is new', async () => {
		const gh = fakeGitHub();
		gh.state.commits = [
			commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z'),
			commit('c2', ['c1'], 'feat(ui): dark mode', '2026-12-10T10:00:00Z')
		];
		gh.state.pulls = [
			{
				number: 4,
				title: 'fix: crash',
				body: 'Body',
				author: 'dev',
				url: 'p4',
				mergedAt: '2026-12-11T00:00:00Z',
				mergeSha: null
			}
		];
		gh.state.releases = [{ tag: 'v1', name: null, url: 'r', publishedAt: '2026-12-05T00:00:00Z' }];
		linkRepo(db, projectId, 'a/b');
		expect(await syncHistory(db, projectId, gh.client, now)).toEqual({ ok: true });

		const source = getSource(db, projectId)!;
		expect(source).toMatchObject({ repo: 'a/b', defaultBranch: 'main', error: null });
		expect(source.syncedAt).toEqual(now);
		const history = getHistory(db, projectId, '2026-12-14');
		expect(history.total).toBe(3);
		expect(history.periods.map((p) => [p.title, p.headline])).toEqual([
			['Unreleased', '1 new thing and 1 fix'],
			['v1', '1 other change']
		]);

		// Next time: read since a day before the last sync, skipping known commits.
		gh.state.pulls = [{ ...gh.state.pulls[0], title: 'fix: crash on load' }];
		gh.state.commits = [commit('c3', ['c2'], 'docs: notes', '2026-12-14T13:00:00Z')];
		gh.state.releases = [];
		await syncHistory(db, projectId, gh.client, new Date('2026-12-14T13:00:00Z'));
		expect(gh.state.asked.at(-2)!.since).toEqual(new Date('2026-12-13T12:00:00Z'));
		expect(gh.state.asked.at(-1)!.known).toBe(2);
		const entries = getEntries(db, projectId);
		expect(entries.map((e) => e.title)).toEqual([
			'Notes',
			'Crash on load',
			'Dark mode',
			'Initial commit'
		]);
		expect(db.select().from(historyRelease).all()).toHaveLength(0);
	});

	it('starts over when the default branch changes', async () => {
		const gh = fakeGitHub();
		gh.state.commits = [commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z')];
		linkRepo(db, projectId, 'a/b');
		await syncHistory(db, projectId, gh.client, now);
		gh.state.branch = 'trunk';
		gh.state.commits = [commit('t1', [], 'feat: trunk', '2026-12-02T10:00:00Z')];
		await syncHistory(db, projectId, gh.client, now);
		expect(gh.state.asked.at(-2)!.since).toBeNull();
		expect(getEntries(db, projectId).map((e) => e.key)).toEqual(['commit-t1']);
	});

	it('keeps the error and what was synced before', async () => {
		const gh = fakeGitHub();
		gh.state.commits = [commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z')];
		linkRepo(db, projectId, 'a/b');
		await syncHistory(db, projectId, gh.client, now);

		gh.state.fail = new GitHubError('Rate limited.');
		expect(await syncHistory(db, projectId, gh.client)).toEqual({
			ok: false,
			error: 'Rate limited.'
		});
		gh.state.fail = new Error('boom');
		expect(await syncHistory(db, projectId, gh.client)).toEqual({
			ok: false,
			error: 'Sync failed: boom'
		});
		expect(getSource(db, projectId)).toMatchObject({ error: 'Sync failed: boom', syncedAt: now });
		expect(getEntries(db, projectId)).toHaveLength(1);
	});

	it('drops an answer for a repository that was switched mid-sync', async () => {
		const gh = fakeGitHub();
		gh.state.commits = [commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z')];
		linkRepo(db, projectId, 'a/b');
		gh.state.beforeAnswer = () => linkRepo(db, projectId, 'c/d');
		await syncHistory(db, projectId, gh.client, now);
		expect(getSource(db, projectId)).toMatchObject({ repo: 'c/d', syncedAt: null });
		expect(db.select().from(historyCommit).all()).toHaveLength(0);
	});

	it('keeps the history when the same repository is linked again, and forgets it otherwise', async () => {
		const gh = fakeGitHub();
		gh.state.commits = [commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z')];
		linkRepo(db, projectId, 'a/b');
		await syncHistory(db, projectId, gh.client, now);

		linkRepo(db, projectId, 'A/B');
		expect(getSource(db, projectId)).toMatchObject({ repo: 'A/B', syncedAt: now });
		expect(getEntries(db, projectId)).toHaveLength(1);

		linkRepo(db, projectId, 'x/y');
		expect(getSource(db, projectId)).toMatchObject({
			repo: 'x/y',
			syncedAt: null,
			defaultBranch: null
		});
		expect(getEntries(db, projectId)).toHaveLength(0);

		db.insert(historyPull)
			.values({ projectId, number: 1, title: 't', url: 'u', mergedAt: '2026-12-01' })
			.run();
		unlinkRepo(db, projectId);
		expect(getSource(db, projectId)).toBeUndefined();
		expect(db.select().from(historyPull).all()).toHaveLength(0);
	});

	it('knows when the copy is stale', () => {
		const source = { projectId, repo: 'a/b', defaultBranch: 'main', error: null };
		expect(isStale({ ...source, syncedAt: null }, now)).toBe(true);
		expect(isStale({ ...source, syncedAt: new Date(now.getTime() - 60_000) }, now)).toBe(false);
		expect(isStale({ ...source, syncedAt: new Date(now.getTime() - 3600_000) }, now)).toBe(true);
	});
});
