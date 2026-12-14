// A small read-only GitHub REST client for Version history: the repository's
// default branch, merged pull requests, commits on a branch and releases.
// Works without a token for public repositories (60 requests an hour); a
// GITHUB_TOKEN raises that and opens private ones.
import type { CommitInput, PullInput, ReleaseInput } from '#lib/history.ts';

export interface GitHubClient {
	defaultBranch(repo: string): Promise<string>;
	/** Pull requests merged into `branch`, most recently updated first, stopping at `since`. */
	mergedPulls(repo: string, branch: string, opts: FetchWindow): Promise<PullInput[]>;
	/**
	 * Commits reachable from `branch`, newest first, up to `max`. Stops after a
	 * page of commits that are all in `known` (already synced).
	 */
	commits(
		repo: string,
		branch: string,
		opts: { max: number; known: ReadonlySet<string> }
	): Promise<CommitInput[]>;
	/** Published releases (drafts left out). */
	releases(repo: string): Promise<ReleaseInput[]>;
}

export interface FetchWindow {
	since: Date | null;
	/** Stop after this many items, so a first sync of a big repository stays quick. */
	max: number;
}

/** A failure worded for the person, shown on the History page. */
export class GitHubError extends Error {}

const PER_PAGE = 100;

interface Paging<T> {
	stop?: (item: T) => boolean;
	enough?: (page: T[]) => boolean;
}

interface ApiPull {
	number: number;
	title: string;
	body: string | null;
	user: { login: string } | null;
	html_url: string;
	merged_at: string | null;
	merge_commit_sha: string | null;
	updated_at: string;
}

interface ApiCommit {
	sha: string;
	html_url: string;
	parents: { sha: string }[];
	author: { login: string } | null;
	commit: {
		message: string;
		author: { name: string; date: string } | null;
		committer: { date: string } | null;
	};
}

interface ApiRelease {
	tag_name: string;
	name: string | null;
	html_url: string;
	draft: boolean;
	published_at: string | null;
}

export function createGitHubClient({
	token,
	fetch: doFetch = fetch,
	baseUrl = 'https://api.github.com'
}: { token?: string; fetch?: typeof fetch; baseUrl?: string } = {}): GitHubClient {
	async function get<T>(repo: string, path: string): Promise<T> {
		const headers: Record<string, string> = {
			accept: 'application/vnd.github+json',
			'x-github-api-version': '2022-11-28',
			'user-agent': 'Trailhead'
		};
		if (token) headers.authorization = `Bearer ${token}`;
		let res: Response;
		try {
			res = await doFetch(`${baseUrl}/repos/${repo}${path}`, { headers });
		} catch {
			throw new GitHubError("Couldn't reach GitHub. Check the connection and sync again.");
		}
		if (res.ok) return (await res.json()) as T;
		if (res.status === 404)
			throw new GitHubError(
				token
					? `GitHub has no repository ${repo} that this token can see.`
					: `GitHub has no public repository ${repo}. For a private one, add a GITHUB_TOKEN to .env.`
			);
		if (res.status === 401) throw new GitHubError('GitHub refused the GITHUB_TOKEN.');
		if (
			(res.status === 403 || res.status === 429) &&
			res.headers.get('x-ratelimit-remaining') === '0'
		) {
			const reset = Number(res.headers.get('x-ratelimit-reset'));
			const at = reset
				? ` until ${new Date(reset * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
				: '';
			throw new GitHubError(
				`GitHub's hourly request limit is used up${at}.${token ? '' : ' A GITHUB_TOKEN in .env raises it.'}`
			);
		}
		throw new GitHubError(`GitHub answered ${res.status} for ${repo}.`);
	}

	/**
	 * Pages of `path` until a short page, `max` items, an item `stop` says is
	 * older than wanted, or a page `enough` says needs no next one.
	 */
	async function pages<T>(
		repo: string,
		path: string,
		max: number,
		{ stop = () => false, enough = () => false }: Paging<T> = {}
	): Promise<T[]> {
		const out: T[] = [];
		for (let page = 1; out.length < max; page++) {
			const items = await get<T[]>(repo, `${path}&per_page=${PER_PAGE}&page=${page}`);
			for (const item of items) {
				if (stop(item) || out.length >= max) return out;
				out.push(item);
			}
			if (items.length < PER_PAGE || enough(items)) break;
		}
		return out;
	}

	return {
		async defaultBranch(repo) {
			const info = await get<{ default_branch: string }>(repo, '');
			return info.default_branch;
		},

		async mergedPulls(repo, branch, { since, max }) {
			const after = since?.toISOString();
			const pulls = await pages<ApiPull>(
				repo,
				`/pulls?state=closed&base=${encodeURIComponent(branch)}&sort=updated&direction=desc`,
				max,
				{ stop: (p) => after !== undefined && p.updated_at < after }
			);
			return pulls
				.filter((p) => p.merged_at)
				.map((p) => ({
					number: p.number,
					title: p.title,
					body: p.body ?? '',
					author: p.user?.login ?? null,
					url: p.html_url,
					mergedAt: p.merged_at!,
					mergeSha: p.merge_commit_sha
				}));
		},

		async commits(repo, branch, { max, known }) {
			// No `since`: a merged branch's commits keep their older dates.
			const commits = await pages<ApiCommit>(
				repo,
				`/commits?sha=${encodeURIComponent(branch)}`,
				max,
				{
					enough: (page) => page.every((c) => known.has(c.sha))
				}
			);
			return commits.map((c) => ({
				sha: c.sha,
				parents: c.parents.map((p) => p.sha),
				message: c.commit.message,
				author: c.author?.login ?? c.commit.author?.name ?? null,
				url: c.html_url,
				committedAt: c.commit.committer?.date ?? c.commit.author?.date ?? ''
			}));
		},

		async releases(repo) {
			const releases = await get<ApiRelease[]>(repo, `/releases?per_page=${PER_PAGE}`);
			return releases
				.filter((r) => !r.draft && r.published_at)
				.map((r) => ({
					tag: r.tag_name,
					name: r.name,
					url: r.html_url,
					publishedAt: r.published_at!
				}));
		}
	};
}
