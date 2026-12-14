import { describe, expect, it } from 'vitest';
import {
	buildEntries,
	groupPeriods,
	headline,
	humanizeScope,
	parseRepo,
	parseRepoForm,
	parseTitle,
	summarize,
	timeAgo,
	weekTitle,
	type CommitInput,
	type HistoryEntry,
	type PullInput
} from './history';

const form = (repo?: string) => {
	const f = new FormData();
	if (repo !== undefined) f.set('repo', repo);
	return f;
};

describe('parseRepo', () => {
	it('reads owner/name, github.com addresses and SSH clone URLs', () => {
		expect(parseRepo('Tadeo-02/Trailhead')).toBe('Tadeo-02/Trailhead');
		expect(parseRepo(' https://github.com/Tadeo-02/Trailhead ')).toBe('Tadeo-02/Trailhead');
		expect(parseRepo('github.com/Tadeo-02/Trailhead.git')).toBe('Tadeo-02/Trailhead');
		expect(parseRepo('https://www.github.com/a/b/pull/3')).toBe('a/b');
		expect(parseRepo('git@github.com:a/my.repo.git')).toBe('a/my.repo');
	});

	it('refuses anything else', () => {
		expect(parseRepo('')).toBeNull();
		expect(parseRepo('just-a-name')).toBeNull();
		expect(parseRepo('https://gitlab.com/a/b')).toBeNull();
		expect(parseRepo('-bad/name')).toBeNull();
		expect(parseRepo('a/..')).toBeNull();
		expect(parseRepo('a/b c')).toBeNull();
	});

	it('validates the form', () => {
		expect(parseRepoForm(form('a/b'))).toEqual({ ok: true, data: { repo: 'a/b' } });
		expect(parseRepoForm(form())).toMatchObject({ ok: false, errors: { repo: /Paste/ } });
		expect(parseRepoForm(form('nope'))).toMatchObject({
			ok: false,
			errors: { repo: /owner\/name/ }
		});
	});
});

describe('parseTitle', () => {
	it('reads Conventional Commits into a category, area and sentence', () => {
		expect(parseTitle('feat(card-table): add the board.')).toEqual({
			category: 'new',
			type: 'feat',
			scope: 'Card table',
			breaking: false,
			title: 'Add the board'
		});
		expect(parseTitle('fix: crash on empty list (#12)')).toMatchObject({
			category: 'fixed',
			scope: null,
			title: 'Crash on empty list'
		});
		expect(parseTitle('perf(db)!: faster queries').breaking).toBe(true);
		expect(parseTitle('chore(deps): bump vite').category).toBe('maintenance');
		expect(parseTitle('refactor: tidy\n\nBREAKING CHANGE: renamed').breaking).toBe(true);
	});

	it('keeps other titles as they are', () => {
		expect(parseTitle('Update README.md')).toMatchObject({
			category: 'other',
			type: null,
			title: 'Update README.md'
		});
		expect(parseTitle('wip: half done').category).toBe('other');
	});

	it('names areas readably', () => {
		expect(humanizeScope('mcp')).toBe('MCP');
		expect(humanizeScope('ui/Home_page')).toBe('UI home page');
	});
});

describe('summarize', () => {
	it('takes the first plain paragraph', () => {
		const body =
			'<!-- template -->\n## Summary\n\n- a list\n\nAdds the **board** with [links](http://x) and `code`:\n\nMore.';
		expect(summarize(body)).toBe('Adds the board with links and code.');
		expect(summarize('')).toBeNull();
		expect(summarize('## Only a heading')).toBeNull();
	});

	it('cuts long paragraphs at a word', () => {
		const text = summarize('word '.repeat(100), 40)!;
		expect(text.length).toBeLessThanOrEqual(40);
		expect(text.endsWith('word…')).toBe(true);
		expect(summarize('x'.repeat(50), 20)).toBe(`${'x'.repeat(19)}…`);
	});
});

const commit = (
	sha: string,
	parents: string[],
	message: string,
	committedAt: string
): CommitInput => ({
	sha,
	parents,
	message,
	author: 'dev',
	url: `https://github.com/a/b/commit/${sha}`,
	committedAt
});

const pull = (
	number: number,
	title: string,
	mergeSha: string | null,
	mergedAt: string,
	body = ''
): PullInput => ({
	number,
	title,
	body,
	author: 'dev',
	url: `https://github.com/a/b/pull/${number}`,
	mergedAt,
	mergeSha
});

describe('buildEntries', () => {
	// main: c1 ← m1 (merges PR 1: f1, f2) ← d1 (direct) ← s1 (squash of PR 2) ← m2 (merge of an unknown PR)
	const commits = [
		commit('c1', [], 'Initial commit', '2026-12-01T10:00:00Z'),
		commit('f1', ['c1'], 'feat(todos): add lists', '2026-12-02T10:00:00Z'),
		commit('f2', ['f1'], 'fix(todos): typo', '2026-12-02T11:00:00Z'),
		commit('fm', ['f2', 'c1'], 'Merge branch main into todos', '2026-12-02T11:30:00Z'),
		commit(
			'm1',
			['c1', 'fm'],
			'Merge pull request #1 from a/todos\n\nTodos',
			'2026-12-02T12:00:00Z'
		),
		commit('d1', ['m1'], 'docs: readme\n\nExplain setup.', '2026-12-03T12:00:00Z'),
		commit(
			's1',
			['d1'],
			'Cards (#2)\n\n* fix(cards): drag\n* feat(cards)!: new board',
			'2026-12-04T12:00:00Z'
		),
		commit('x1', ['s1'], 'chore: side', '2026-12-04T13:00:00Z'),
		commit('m2', ['s1', 'x1'], 'Merge pull request #9 from a/side', '2026-12-05T12:00:00Z')
	];
	const pulls = [
		pull(1, 'Todos', 'm1', '2026-12-02T12:00:00Z', 'Adds to-dos.'),
		pull(2, 'Cards', 's1', '2026-12-04T12:00:00Z'),
		pull(3, 'feat: old o…', null, '2026-11-01T12:00:00Z', '…ne and more\nDetails here.')
	];

	const entries = buildEntries(pulls, commits);
	const byKey = new Map(entries.map((e) => [e.key, e]));

	it('makes one entry per PR and per direct commit, newest first', () => {
		expect(entries.map((e) => e.key)).toEqual(['pr-2', 'commit-d1', 'pr-1', 'commit-c1', 'pr-3']);
	});

	it("titles a PR from its strongest commit when its own title isn't conventional", () => {
		expect(byKey.get('pr-1')).toMatchObject({
			category: 'new',
			scope: 'Todos',
			title: 'Add lists',
			summary: 'Adds to-dos.',
			commits: 2
		});
		expect(byKey.get('pr-2')).toMatchObject({
			category: 'new',
			breaking: true,
			title: 'New board',
			commits: null
		});
	});

	it('mends titles GitHub cut short', () => {
		expect(byKey.get('pr-3')).toMatchObject({
			title: 'Old one and more',
			summary: 'Details here.'
		});
	});

	it('describes direct commits by their short sha', () => {
		expect(byKey.get('commit-d1')).toMatchObject({
			category: 'maintenance',
			sha: 'd1',
			number: null,
			summary: 'Explain setup.'
		});
	});

	it('copes with nothing synced', () => {
		expect(buildEntries([], [])).toEqual([]);
	});
});

const entry = (category: HistoryEntry['category'], at: string, breaking = false): HistoryEntry => ({
	category,
	type: null,
	scope: null,
	breaking,
	title: `${category} at ${at}`,
	key: `${category}-${at}`,
	kind: 'commit',
	number: null,
	sha: 'abc',
	summary: null,
	author: null,
	url: 'u',
	at,
	commits: null
});

describe('periods', () => {
	it('sums a period up in words', () => {
		expect(headline([])).toBe('No changes');
		expect(headline([entry('new', 'a')])).toBe('1 new thing');
		expect(
			headline([
				entry('new', 'a'),
				entry('new', 'b'),
				entry('fixed', 'c'),
				entry('improved', 'd'),
				entry('other', 'e'),
				entry('maintenance', 'f'),
				entry('maintenance', 'g')
			])
		).toBe('2 new things, 1 fix, 1 improvement, 1 other change and 2 behind-the-scenes changes');
		expect(headline([entry('fixed', 'a'), entry('fixed', 'b')])).toBe('2 fixes');
	});

	it('groups by week without releases', () => {
		const today = '2026-12-14'; // Monday; the week starts Sunday the 13th
		const periods = groupPeriods(
			[
				entry('fixed', '2026-12-14T12:00:00'),
				entry('new', '2026-12-13T12:00:00', true),
				entry('new', '2026-12-08T12:00:00'),
				entry('maintenance', '2026-11-20T12:00:00')
			],
			[],
			today
		);
		expect(periods.map((p) => [p.title, p.date])).toEqual([
			['This week', '2026-12-13'],
			['Last week', '2026-12-06'],
			['Week of Nov 15', '2026-11-15']
		]);
		expect(periods[0].sections.map((s) => s.label)).toEqual(['New', 'Fixed']);
		expect(periods[0].breaking).toBe(1);
		expect(weekTitle('2025-12-07', today)).toBe('Week of Dec 7, 2025');
	});

	it('groups by release, with later changes as Unreleased', () => {
		const periods = groupPeriods(
			[
				entry('new', '2026-12-10T00:00:00Z'),
				entry('fixed', '2026-12-05T00:00:00Z'),
				entry('new', '2026-12-01T00:00:00Z')
			],
			[
				{ tag: 'v0.2.0', name: ' ', url: 'r2', publishedAt: '2026-12-06T00:00:00Z' },
				{ tag: 'v0.1.0', name: 'First', url: 'r1', publishedAt: '2026-12-02T00:00:00Z' },
				{ tag: 'v0.0.1', name: null, url: 'r0', publishedAt: '2026-11-01T00:00:00Z' }
			],
			'2026-12-14'
		);
		expect(periods.map((p) => [p.kind, p.title, p.headline])).toEqual([
			['unreleased', 'Unreleased', '1 new thing'],
			['release', 'v0.2.0', '1 fix'],
			['release', 'First', '1 new thing'],
			['release', 'v0.0.1', 'No changes']
		]);
		expect(periods[1].url).toBe('r2');
	});

	it('leaves out Unreleased when the latest release has everything', () => {
		const periods = groupPeriods(
			[entry('new', '2026-12-01T00:00:00Z')],
			[{ tag: 'v1', name: null, url: 'r', publishedAt: '2026-12-02T00:00:00Z' }],
			'2026-12-14'
		);
		expect(periods.map((p) => p.title)).toEqual(['v1']);
	});
});

describe('timeAgo', () => {
	const now = new Date('2026-12-14T12:00:00Z');
	const before = (ms: number) => new Date(now.getTime() - ms);
	it('says how long ago', () => {
		expect(timeAgo(before(10_000), now)).toBe('just now');
		expect(timeAgo(before(60_000), now)).toBe('1 minute ago');
		expect(timeAgo(before(5 * 60_000), now)).toBe('5 minutes ago');
		expect(timeAgo(before(3 * 3600_000), now)).toBe('3 hours ago');
		expect(timeAgo(before(50 * 3600_000), now)).toBe('2 days ago');
	});
});
