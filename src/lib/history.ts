// Version history: turn a repository's pull requests and commits into short,
// plain-language entries grouped by release or by week. Pure, so the page, the
// MCP server and tests share it. Syncing from GitHub lives in server/history.ts.
import { weekStart } from './lineup';
import { addDays, localIsoDate, type ParseResult } from './todos';

// ---- Linking a repository ----

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * "owner/name" from what someone typed or pasted: owner/name, a github.com URL
 * (any page in the repo, with or without .git) or an SSH clone address.
 * Null when it isn't a GitHub repository.
 */
export function parseRepo(input: string): string | null {
	let value = input.trim();
	const ssh = /^git@github\.com:(.+)$/i.exec(value);
	if (ssh) value = ssh[1];
	else if (/^(https?:\/\/)?(www\.)?github\.com\//i.test(value))
		value = value.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
	else if (/^[a-z]+:\/\//i.test(value)) return null;
	const [owner, rawName] = value.split(/[/?#]/);
	const name = rawName?.replace(/\.git$/i, '');
	if (!owner || !name || !OWNER.test(owner) || !NAME.test(name) || /^\.+$/.test(name)) return null;
	return `${owner}/${name}`;
}

export function parseRepoForm(form: FormData): ParseResult<{ repo: string }> {
	const raw = form.get('repo');
	const text = typeof raw === 'string' ? raw.trim() : '';
	if (!text) return { ok: false, errors: { repo: 'Paste a GitHub repository or its address.' } };
	const repo = parseRepo(text);
	if (!repo)
		return {
			ok: false,
			errors: { repo: 'Use owner/name or a github.com address, like Tadeo-02/Trailhead.' }
		};
	return { ok: true, data: { repo } };
}

// ---- Reading Conventional Commits ----

export type Category = 'new' | 'fixed' | 'improved' | 'other' | 'maintenance';

/** Sections of a period, in the order they show. */
export const CATEGORIES: readonly Category[] = ['new', 'fixed', 'improved', 'other', 'maintenance'];

export const CATEGORY_LABEL: Record<Category, string> = {
	new: 'New',
	fixed: 'Fixed',
	improved: 'Improved',
	other: 'Other changes',
	maintenance: 'Behind the scenes'
};

const CATEGORY_OF_TYPE: Record<string, Category> = {
	feat: 'new',
	feature: 'new',
	fix: 'fixed',
	bugfix: 'fixed',
	hotfix: 'fixed',
	perf: 'improved',
	refactor: 'improved',
	style: 'improved',
	revert: 'improved',
	docs: 'maintenance',
	doc: 'maintenance',
	test: 'maintenance',
	tests: 'maintenance',
	ci: 'maintenance',
	build: 'maintenance',
	chore: 'maintenance',
	deps: 'maintenance'
};

/** Which category says the most about a change, for picking one title among several commits. */
const WEIGHT: Record<Category, number> = {
	new: 4,
	fixed: 3,
	improved: 2,
	maintenance: 1,
	other: 0
};

export interface ParsedTitle {
	category: Category;
	/** The Conventional Commit type as written (lowercase), or null when the title isn't one. */
	type: string | null;
	scope: string | null;
	breaking: boolean;
	/** The description, cleaned up to read as a sentence. */
	title: string;
}

const CONVENTIONAL = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;

/** Capitalized, without a trailing "(#12)" or period. */
export function humanizeSubject(subject: string): string {
	const text = subject
		.trim()
		.replace(/\s*\(#\d+\)$/, '')
		.replace(/\.+$/, '')
		.trim();
	return text.charAt(0).toUpperCase() + text.slice(1);
}

const ACRONYMS = new Set([
	'api',
	'ci',
	'cli',
	'css',
	'db',
	'html',
	'ical',
	'js',
	'mcp',
	'pr',
	'sql',
	'ts',
	'ui',
	'url',
	'ux'
]);

/** "card-table" → "Card table", "mcp" → "MCP". */
export function humanizeScope(scope: string): string {
	const words = scope
		.trim()
		.split(/[-_/\s]+/)
		.filter(Boolean)
		.map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLowerCase()));
	const text = words.join(' ');
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Read a commit message or PR title (only its first line counts, plus BREAKING CHANGE notes). */
export function parseTitle(message: string): ParsedTitle {
	const [first = '', ...rest] = message.split('\n');
	const breakingNote = /^BREAKING[ -]CHANGE:/m.test(rest.join('\n'));
	const match = CONVENTIONAL.exec(first.trim());
	const category = match ? CATEGORY_OF_TYPE[match[1].toLowerCase()] : undefined;
	if (!match || !category)
		return {
			category: 'other',
			type: null,
			scope: null,
			breaking: breakingNote,
			title: humanizeSubject(first)
		};
	const scope = match[2]?.trim();
	return {
		category,
		type: match[1].toLowerCase(),
		scope: scope ? humanizeScope(scope) : null,
		breaking: Boolean(match[3]) || breakingNote,
		title: humanizeSubject(match[4])
	};
}

/** The most telling of several messages: breaking first, then New > Fixed > Improved > the rest. */
function strongest(messages: readonly string[]): ParsedTitle | null {
	let best: ParsedTitle | null = null;
	for (const message of messages) {
		const parsed = parseTitle(message);
		if (parsed.type === null) continue;
		const score = (p: ParsedTitle) => (p.breaking ? 10 : 0) + WEIGHT[p.category];
		if (!best || score(parsed) > score(best)) best = parsed;
	}
	return best;
}

const SKIPPED_PARAGRAPH =
	/^(#|<!--|---|\*\*\*|- \[|\* |- |\d+\. |```|>|\||co-authored-by:|signed-off-by:|breaking[ -]change:)/i;

/** The first plain paragraph of a PR description or commit body, flattened, or null. */
export function summarize(body: string, max = 240): string | null {
	const paragraph = body
		.replace(/\r\n/g, '\n')
		.replace(/<!--[\s\S]*?-->/g, '')
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.find((p) => p && !SKIPPED_PARAGRAPH.test(p));
	if (!paragraph) return null;
	const flat = paragraph
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/(\*\*|__|`)/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (flat.length <= max) return flat.replace(/:$/, '.');
	const cut = flat.slice(0, max - 1);
	const space = cut.lastIndexOf(' ');
	return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

// ---- Entries ----

export interface PullInput {
	number: number;
	title: string;
	body: string;
	author: string | null;
	url: string;
	mergedAt: string;
	mergeSha: string | null;
}

export interface CommitInput {
	sha: string;
	/** First parent first. */
	parents: readonly string[];
	message: string;
	author: string | null;
	url: string;
	committedAt: string;
}

export interface HistoryEntry extends ParsedTitle {
	/** `pr-12` or `commit-<sha>`: stable, for keys. */
	key: string;
	kind: 'pr' | 'commit';
	/** PR number, or null for a commit. */
	number: number | null;
	/** Short sha for a commit, or null for a PR. */
	sha: string | null;
	summary: string | null;
	author: string | null;
	url: string;
	/** ISO 8601 timestamp it landed on the default branch. */
	at: string;
	/** Commits the PR brought in, when known (merge-commit PRs whose commits were synced). */
	commits: number | null;
}

/** Commits on the branch's own line (head, its first parent, and so on), newest first. */
function firstParentLine(commits: ReadonlyMap<string, CommitInput>): CommitInput[] {
	const referenced = new Set<string>();
	for (const c of commits.values()) for (const p of c.parents) referenced.add(p);
	const heads = [...commits.values()]
		.filter((c) => !referenced.has(c.sha))
		.sort((a, b) => b.committedAt.localeCompare(a.committedAt));
	const line: CommitInput[] = [];
	const seen = new Set<string>();
	for (
		let c: CommitInput | undefined = heads[0];
		c && !seen.has(c.sha);
		c = commits.get(c.parents[0])
	) {
		seen.add(c.sha);
		line.push(c);
	}
	return line;
}

/** Commits a merge brought in: its second parent and that side's first parents, up to the main line. */
function mergedSide(
	merge: CommitInput,
	commits: ReadonlyMap<string, CommitInput>,
	mainLine: ReadonlySet<string>
): CommitInput[] {
	const side: CommitInput[] = [];
	const seen = new Set<string>();
	for (
		let c = commits.get(merge.parents[1]);
		c && !mainLine.has(c.sha) && !seen.has(c.sha);
		c = commits.get(c.parents[0])
	) {
		seen.add(c.sha);
		side.push(c);
	}
	return side;
}

/**
 * GitHub cuts long PR titles made from a commit at 72 characters, ending the
 * title with "…" and starting the description with "…" and the rest.
 */
function untruncate(pull: PullInput): PullInput {
	if (!pull.title.endsWith('…') || !pull.body.startsWith('…')) return pull;
	const [rest, ...body] = pull.body.slice(1).split('\n');
	return { ...pull, title: pull.title.slice(0, -1) + rest.trim(), body: body.join('\n') };
}

const isMergeMessage = (message: string) =>
	/^Merge (pull request|branch|remote-tracking)/.test(message);

/**
 * One entry per merged PR, plus one per commit made straight on the default
 * branch (merge commits left out), newest first.
 */
export function buildEntries(
	pulls: readonly PullInput[],
	commits: readonly CommitInput[]
): HistoryEntry[] {
	const bySha = new Map(commits.map((c) => [c.sha, c]));
	const line = firstParentLine(bySha);
	const onLine = new Set(line.map((c) => c.sha));
	const pullBySha = new Map(pulls.filter((p) => p.mergeSha).map((p) => [p.mergeSha!, p]));
	const entries: HistoryEntry[] = [];

	for (const raw of pulls) {
		const pull = untruncate(raw);
		const merge = pull.mergeSha ? bySha.get(pull.mergeSha) : undefined;
		const side = merge && merge.parents.length > 1 ? mergedSide(merge, bySha, onLine) : [];
		const ownCommits = side.map((c) => c.message).filter((m) => !isMergeMessage(m));
		// A squash merge lists the PR's commits as "* feat: …" lines in its body.
		const squashed =
			merge && merge.parents.length === 1
				? merge.message
						.split('\n')
						.slice(1)
						.filter((l) => l.startsWith('* '))
						.map((l) => l.slice(2))
				: [];
		let parsed = parseTitle(pull.title);
		if (parsed.type === null) {
			const fallback = strongest([...ownCommits, ...squashed]);
			if (fallback) parsed = { ...fallback, breaking: fallback.breaking || parsed.breaking };
		}
		entries.push({
			...parsed,
			key: `pr-${pull.number}`,
			kind: 'pr',
			number: pull.number,
			sha: null,
			summary: summarize(pull.body),
			author: pull.author,
			url: pull.url,
			at: pull.mergedAt,
			commits: side.length > 0 ? ownCommits.length : null
		});
	}

	for (const commit of line) {
		if (pullBySha.has(commit.sha) || commit.parents.length > 1) continue;
		if (isMergeMessage(commit.message)) continue;
		const [, ...body] = commit.message.split('\n');
		entries.push({
			...parseTitle(commit.message),
			key: `commit-${commit.sha}`,
			kind: 'commit',
			number: null,
			sha: commit.sha.slice(0, 7),
			summary: summarize(body.join('\n')),
			author: commit.author,
			url: commit.url,
			at: commit.committedAt,
			commits: null
		});
	}

	return entries.sort((a, b) => b.at.localeCompare(a.at));
}

// ---- Periods ----

export interface ReleaseInput {
	tag: string;
	name: string | null;
	url: string;
	publishedAt: string;
}

export interface HistorySection {
	category: Category;
	label: string;
	entries: HistoryEntry[];
}

export interface HistoryPeriod {
	key: string;
	kind: 'release' | 'unreleased' | 'week';
	title: string;
	/** Release page, for releases. */
	url: string | null;
	/** Local YYYY-MM-DD: the release day, or the week's first day. */
	date: string | null;
	/** One line: "2 new things, 1 fix and 3 behind-the-scenes changes". */
	headline: string;
	breaking: number;
	sections: HistorySection[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const PHRASE: Record<Category, (n: number) => string> = {
	new: (n) => plural(n, 'new thing', 'new things'),
	fixed: (n) => plural(n, 'fix', 'fixes'),
	improved: (n) => plural(n, 'improvement', 'improvements'),
	other: (n) => plural(n, 'other change', 'other changes'),
	maintenance: (n) => plural(n, 'behind-the-scenes change', 'behind-the-scenes changes')
};

/** "2 new things, 1 fix and 3 behind-the-scenes changes". */
export function headline(entries: readonly HistoryEntry[]): string {
	const parts = CATEGORIES.map((c) => {
		const n = entries.filter((e) => e.category === c).length;
		return n ? PHRASE[c](n) : '';
	}).filter(Boolean);
	if (parts.length === 0) return 'No changes';
	if (parts.length === 1) return parts[0];
	return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

function sectionsOf(entries: readonly HistoryEntry[]): HistorySection[] {
	return CATEGORIES.map((category) => ({
		category,
		label: CATEGORY_LABEL[category],
		entries: entries
			.filter((e) => e.category === category)
			.sort((a, b) => Number(b.breaking) - Number(a.breaking) || b.at.localeCompare(a.at))
	})).filter((s) => s.entries.length > 0);
}

/** "Dec 7" (with the year when it isn't this year). */
function shortDate(date: string, today: string): string {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
		timeZone: 'UTC'
	});
}

/** "This week", "Last week" or "Week of Dec 7". */
export function weekTitle(start: string, today: string): string {
	const current = weekStart(today);
	if (start === current) return 'This week';
	if (start === addDays(current, -7)) return 'Last week';
	return `Week of ${shortDate(start, today)}`;
}

function period(
	key: string,
	kind: HistoryPeriod['kind'],
	title: string,
	url: string | null,
	date: string | null,
	entries: HistoryEntry[]
): HistoryPeriod {
	return {
		key,
		kind,
		title,
		url,
		date,
		headline: headline(entries),
		breaking: entries.filter((e) => e.breaking).length,
		sections: sectionsOf(entries)
	};
}

const localDay = (iso: string) => localIsoDate(new Date(iso));

/**
 * Entries grouped newest first: by release when the repository publishes
 * releases (changes since the latest one under "Unreleased"), otherwise by week.
 */
export function groupPeriods(
	entries: readonly HistoryEntry[],
	releases: readonly ReleaseInput[],
	today: string
): HistoryPeriod[] {
	if (releases.length > 0) {
		const ordered = [...releases].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
		const buckets = new Map<string, HistoryEntry[]>();
		for (const entry of entries) {
			const release = ordered.find((r) => r.publishedAt >= entry.at);
			const key = release?.tag ?? '';
			buckets.set(key, [...(buckets.get(key) ?? []), entry]);
		}
		const periods: HistoryPeriod[] = [];
		const unreleased = buckets.get('');
		if (unreleased)
			periods.push(period('unreleased', 'unreleased', 'Unreleased', null, null, unreleased));
		for (const r of ordered.reverse())
			periods.push(
				period(
					`release-${r.tag}`,
					'release',
					r.name?.trim() || r.tag,
					r.url,
					localDay(r.publishedAt),
					buckets.get(r.tag) ?? []
				)
			);
		return periods;
	}

	const weeks = new Map<string, HistoryEntry[]>();
	for (const entry of entries) {
		const start = weekStart(localDay(entry.at));
		weeks.set(start, [...(weeks.get(start) ?? []), entry]);
	}
	return [...weeks.entries()]
		.sort(([a], [b]) => b.localeCompare(a))
		.map(([start, list]) =>
			period(`week-${start}`, 'week', weekTitle(start, today), null, start, list)
		);
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function timeAgo(then: Date, now: Date): string {
	const minutes = Math.floor((now.getTime() - then.getTime()) / 60000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${plural(minutes, 'minute', 'minutes')} ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${plural(hours, 'hour', 'hours')} ago`;
	return `${plural(Math.floor(hours / 24), 'day', 'days')} ago`;
}
