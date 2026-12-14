import { describe, expect, it } from 'vitest';
import { createGitHubClient, GitHubError } from './github';

type Route = (url: URL) => Response | Promise<Response>;

/** A fetch that answers from `route` and records the URLs and headers asked for. */
function fakeFetch(route: Route) {
	const calls: { url: URL; headers: Record<string, string> }[] = [];
	const fetch = (async (input: string, init?: RequestInit) => {
		const url = new URL(input);
		calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
		return route(url);
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

const json = (body: unknown, init: ResponseInit = {}) =>
	new Response(JSON.stringify(body), { status: 200, ...init });

const apiPull = (number: number, updated: string, merged: string | null) => ({
	number,
	title: `PR ${number}`,
	body: number === 1 ? null : 'Body',
	user: number === 1 ? null : { login: 'dev' },
	html_url: `https://github.com/a/b/pull/${number}`,
	merged_at: merged,
	merge_commit_sha: `m${number}`,
	updated_at: updated
});

const apiCommit = (sha: string) => ({
	sha,
	html_url: `https://github.com/a/b/commit/${sha}`,
	parents: [{ sha: `${sha}-parent` }],
	author: sha === 'x' ? null : { login: 'dev' },
	commit: {
		message: `feat: ${sha}`,
		author: sha === 'y' ? null : { name: 'Dev Name', date: '2026-12-01T00:00:00Z' },
		committer: sha === 'x' ? null : { date: '2026-12-02T00:00:00Z' }
	}
});

describe('GitHub client', () => {
	it('reads the default branch, sending the token', async () => {
		const { fetch, calls } = fakeFetch(() => json({ default_branch: 'main' }));
		const gh = createGitHubClient({ fetch, token: 'secret' });
		expect(await gh.defaultBranch('a/b')).toBe('main');
		expect(calls[0].url.pathname).toBe('/repos/a/b');
		expect(calls[0].headers.authorization).toBe('Bearer secret');
	});

	it('pages merged pull requests until they are older than the last sync', async () => {
		const page1 = Array.from({ length: 100 }, (_, i) =>
			apiPull(i + 1, '2026-12-10T00:00:00Z', i % 2 ? null : '2026-12-09T00:00:00Z')
		);
		const page2 = [
			apiPull(200, '2026-12-08T00:00:00Z', 'x'),
			apiPull(201, '2026-11-01T00:00:00Z', 'y')
		];
		const { fetch, calls } = fakeFetch((url) =>
			json(url.searchParams.get('page') === '1' ? page1 : page2)
		);
		const gh = createGitHubClient({ fetch });
		const pulls = await gh.mergedPulls('a/b', 'main', {
			since: new Date('2026-12-01T00:00:00Z'),
			max: 1000
		});
		expect(pulls).toHaveLength(51);
		expect(pulls[0]).toEqual({
			number: 1,
			title: 'PR 1',
			body: '',
			author: null,
			url: 'https://github.com/a/b/pull/1',
			mergedAt: '2026-12-09T00:00:00Z',
			mergeSha: 'm1'
		});
		expect(calls.map((c) => c.url.searchParams.get('page'))).toEqual(['1', '2']);
		expect(calls[0].url.searchParams.get('base')).toBe('main');
		expect(calls[0].headers.authorization).toBeUndefined();
	});

	it('stops at the most it was asked for', async () => {
		const { fetch } = fakeFetch(() =>
			json(Array.from({ length: 100 }, (_, i) => apiPull(i, '2026-12-10', '2026-12-10')))
		);
		const pulls = await createGitHubClient({ fetch }).mergedPulls('a/b', 'main', {
			since: null,
			max: 3
		});
		expect(pulls).toHaveLength(3);
	});

	it('pages commits until a page holds nothing new', async () => {
		const full = (prefix: string) =>
			Array.from({ length: 100 }, (_, i) => apiCommit(`${prefix}${i}`));
		const pages: Record<string, unknown[]> = { '1': full('n'), '2': full('k'), '3': full('z') };
		const { fetch, calls } = fakeFetch((url) => json(pages[url.searchParams.get('page')!]));
		const known = new Set(full('k').map((c) => c.sha));
		const commits = await createGitHubClient({ fetch }).commits('a/b', 'dev', { max: 1000, known });
		expect(commits).toHaveLength(200);
		expect(calls).toHaveLength(2);
		expect(calls[0].url.searchParams.get('sha')).toBe('dev');
		expect(commits[0]).toEqual({
			sha: 'n0',
			parents: ['n0-parent'],
			message: 'feat: n0',
			author: 'dev',
			url: 'https://github.com/a/b/commit/n0',
			committedAt: '2026-12-02T00:00:00Z'
		});
	});

	it('falls back on commit author names and dates', async () => {
		const { fetch } = fakeFetch(() => json([apiCommit('x'), apiCommit('y')]));
		const commits = await createGitHubClient({ fetch }).commits('a/b', 'main', {
			max: 10,
			known: new Set()
		});
		expect(commits.map((c) => [c.author, c.committedAt])).toEqual([
			['Dev Name', '2026-12-01T00:00:00Z'],
			['dev', '2026-12-02T00:00:00Z']
		]);
	});

	it('lists published releases only', async () => {
		const { fetch } = fakeFetch(() =>
			json([
				{ tag_name: 'v2', name: null, html_url: 'r2', draft: true, published_at: null },
				{ tag_name: 'v1', name: 'One', html_url: 'r1', draft: false, published_at: '2026-12-01' }
			])
		);
		expect(await createGitHubClient({ fetch }).releases('a/b')).toEqual([
			{ tag: 'v1', name: 'One', url: 'r1', publishedAt: '2026-12-01' }
		]);
	});

	it('explains failures in words', async () => {
		const failing = async (res: Response | Error, token?: string) => {
			const fetch = (() =>
				res instanceof Error
					? Promise.reject(res)
					: Promise.resolve(res)) as typeof globalThis.fetch;
			const err = await createGitHubClient({ fetch, token })
				.defaultBranch('a/b')
				.catch((e: unknown) => e);
			expect(err).toBeInstanceOf(GitHubError);
			return (err as Error).message;
		};
		expect(await failing(new Error('offline'))).toMatch(/Couldn't reach GitHub/);
		expect(await failing(new Response('', { status: 404 }))).toMatch(/GITHUB_TOKEN to .env/);
		expect(await failing(new Response('', { status: 404 }), 't')).toMatch(/this token can see/);
		expect(await failing(new Response('', { status: 401 }), 't')).toMatch(/refused/);
		const limited = (reset?: string) =>
			new Response('', {
				status: 403,
				headers: { 'x-ratelimit-remaining': '0', ...(reset ? { 'x-ratelimit-reset': reset } : {}) }
			});
		expect(await failing(limited('1797216000'))).toMatch(/used up until .*GITHUB_TOKEN/);
		expect(await failing(limited(), 't')).toBe("GitHub's hourly request limit is used up.");
		expect(await failing(new Response('', { status: 500 }))).toBe('GitHub answered 500 for a/b.');
	});
});
