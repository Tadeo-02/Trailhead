// Version history data layer: which GitHub repository a project follows, and
// a synced copy of its merged pull requests, commits and releases.
import { and, eq, ne } from 'drizzle-orm';
import {
	historyCommit,
	historyPull,
	historyRelease,
	historySource,
	type HistorySource
} from './db/schema';
import type { Db } from './todos';
import { GitHubError, type GitHubClient } from './github';
import { buildEntries, groupPeriods, type HistoryEntry, type HistoryPeriod } from '#lib/history.ts';

/** A visit after this long syncs again on its own. */
export const STALE_AFTER_MS = 15 * 60 * 1000;
/** How much a first sync reads, so a big repository stays quick (later syncs only read what's new). */
export const FIRST_SYNC = { pulls: 300, commits: 600 };
/** Later syncs re-read a day before the last one, to catch PRs merged while it ran. */
const OVERLAP_MS = 24 * 60 * 60 * 1000;

export function getSource(db: Db, projectId: string): HistorySource | undefined {
	return db.select().from(historySource).where(eq(historySource.projectId, projectId)).get();
}

function clearSynced(db: Db, projectId: string) {
	db.delete(historyPull).where(eq(historyPull.projectId, projectId)).run();
	db.delete(historyCommit).where(eq(historyCommit.projectId, projectId)).run();
	db.delete(historyRelease).where(eq(historyRelease.projectId, projectId)).run();
}

/** Follow `repo` (owner/name). Switching to another repository forgets the old one's history. */
export function linkRepo(db: Db, projectId: string, repo: string): void {
	db.transaction((tx) => {
		const current = getSource(tx, projectId);
		if (current?.repo.toLowerCase() === repo.toLowerCase()) {
			tx.update(historySource).set({ repo }).where(eq(historySource.projectId, projectId)).run();
			return;
		}
		clearSynced(tx, projectId);
		tx.insert(historySource)
			.values({ projectId, repo })
			.onConflictDoUpdate({
				target: historySource.projectId,
				set: { repo, defaultBranch: null, syncedAt: null, error: null }
			})
			.run();
	});
}

export function unlinkRepo(db: Db, projectId: string): void {
	db.transaction((tx) => {
		clearSynced(tx, projectId);
		tx.delete(historySource).where(eq(historySource.projectId, projectId)).run();
	});
}

function knownShas(db: Db, projectId: string): Set<string> {
	const rows = db
		.select({ sha: historyCommit.sha })
		.from(historyCommit)
		.where(eq(historyCommit.projectId, projectId))
		.all();
	return new Set(rows.map((r) => r.sha));
}

export function isStale(source: HistorySource, now = new Date()): boolean {
	return !source.syncedAt || now.getTime() - source.syncedAt.getTime() > STALE_AFTER_MS;
}

export type SyncResult = { ok: true } | { ok: false; error: string };

/**
 * Bring the copy up to date with GitHub. Failures are kept on the source (and
 * returned) for the page to show; what was synced before stays.
 */
export async function syncHistory(
	db: Db,
	projectId: string,
	github: GitHubClient,
	now = new Date()
): Promise<SyncResult> {
	const source = getSource(db, projectId);
	if (!source) return { ok: false, error: 'Link a GitHub repository first.' };
	const { repo } = source;
	try {
		const branch = await github.defaultBranch(repo);
		const fresh = branch !== source.defaultBranch || !source.syncedAt;
		const since = fresh ? null : new Date(source.syncedAt!.getTime() - OVERLAP_MS);
		const [pulls, commits, releases] = await Promise.all([
			github.mergedPulls(repo, branch, { since, max: FIRST_SYNC.pulls }),
			github.commits(repo, branch, {
				max: FIRST_SYNC.commits,
				known: fresh ? new Set() : knownShas(db, projectId)
			}),
			github.releases(repo)
		]);
		db.transaction((tx) => {
			// The person may have switched repositories while GitHub answered.
			if (getSource(tx, projectId)?.repo !== repo) return;
			if (fresh) clearSynced(tx, projectId);
			for (const p of pulls)
				tx.insert(historyPull)
					.values({ projectId, ...p })
					.onConflictDoUpdate({
						target: [historyPull.projectId, historyPull.number],
						set: { title: p.title, body: p.body, mergedAt: p.mergedAt, mergeSha: p.mergeSha }
					})
					.run();
			for (const c of commits)
				tx.insert(historyCommit)
					.values({ projectId, ...c, parents: c.parents.join(' ') })
					.onConflictDoNothing()
					.run();
			tx.delete(historyRelease).where(eq(historyRelease.projectId, projectId)).run();
			for (const r of releases)
				tx.insert(historyRelease)
					.values({ projectId, ...r })
					.run();
			tx.update(historySource)
				.set({ defaultBranch: branch, syncedAt: now, error: null })
				.where(eq(historySource.projectId, projectId))
				.run();
		});
		return { ok: true };
	} catch (err) {
		const error =
			err instanceof GitHubError ? err.message : `Sync failed: ${(err as Error).message}`;
		db.update(historySource)
			.set({ error })
			.where(and(eq(historySource.projectId, projectId), eq(historySource.repo, repo)))
			.run();
		return { ok: false, error };
	}
}

/** Every entry synced for a project, newest first. */
export function getEntries(db: Db, projectId: string): HistoryEntry[] {
	const pulls = db.select().from(historyPull).where(eq(historyPull.projectId, projectId)).all();
	const commits = db
		.select()
		.from(historyCommit)
		.where(eq(historyCommit.projectId, projectId))
		.all()
		.map((c) => ({ ...c, parents: c.parents ? c.parents.split(' ') : [] }));
	return buildEntries(pulls, commits);
}

export interface History {
	source: HistorySource | null;
	periods: HistoryPeriod[];
	total: number;
}

/** The project's history as periods (newest first) ready to show. */
export function getHistory(db: Db, projectId: string, today: string): History {
	const source = getSource(db, projectId) ?? null;
	if (!source) return { source, periods: [], total: 0 };
	const entries = getEntries(db, projectId);
	const releases = db
		.select()
		.from(historyRelease)
		.where(and(eq(historyRelease.projectId, projectId), ne(historyRelease.publishedAt, '')))
		.all();
	return { source, periods: groupPeriods(entries, releases, today), total: entries.length };
}
