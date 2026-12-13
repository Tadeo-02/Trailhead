import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { project, projectTool, scheduleEntry } from './db/schema';
import type { Db } from './todos';
import { inWindow, type LineupWindow } from '#lib/lineup.ts';

export interface LineupMilestone {
	id: string;
	title: string;
	on: string;
}

export interface LineupRow {
	id: string;
	name: string;
	pinned: boolean;
	/** null for a project with no dates that still has milestones in view. */
	startsOn: string | null;
	endsOn: string | null;
	milestones: LineupMilestone[];
}

export interface LineupProject {
	id: string;
	name: string;
	startsOn: string | null;
	endsOn: string | null;
}

export interface Lineup {
	/** Projects running in the window, or with milestones in it, by start date. */
	rows: LineupRow[];
	/** Dated projects that don't touch the window. */
	outside: LineupProject[];
	/** Projects with no dates and nothing in view. */
	undated: LineupProject[];
}

/**
 * Everything the Lineup shows for a window: every project's dates, plus Schedule
 * milestones in the window from projects that have the Schedule switched on.
 */
export function getLineup(db: Db, win: LineupWindow): Lineup {
	const all = db
		.select({
			id: project.id,
			name: project.name,
			pinned: project.pinned,
			startsOn: project.startsOn,
			endsOn: project.endsOn
		})
		.from(project)
		.orderBy(asc(project.startsOn), asc(project.name))
		.all();

	const scheduleOff = new Set(
		db
			.select({ projectId: projectTool.projectId })
			.from(projectTool)
			.where(and(eq(projectTool.tool, 'schedule'), eq(projectTool.enabled, false)))
			.all()
			.map((r) => r.projectId)
	);

	const ids = all.map((p) => p.id).filter((id) => !scheduleOff.has(id));
	const milestones = new Map<string, LineupMilestone[]>();
	if (ids.length) {
		const found = db
			.select({
				id: scheduleEntry.id,
				projectId: scheduleEntry.projectId,
				title: scheduleEntry.title,
				on: scheduleEntry.startsOn
			})
			.from(scheduleEntry)
			.where(
				and(
					eq(scheduleEntry.kind, 'milestone'),
					inArray(scheduleEntry.projectId, ids),
					gte(scheduleEntry.startsOn, win.from),
					lte(scheduleEntry.startsOn, win.to)
				)
			)
			.orderBy(asc(scheduleEntry.startsOn), asc(scheduleEntry.title))
			.all();
		for (const { projectId, ...m } of found) {
			const list = milestones.get(projectId) ?? [];
			list.push(m);
			milestones.set(projectId, list);
		}
	}

	const lineup: Lineup = { rows: [], outside: [], undated: [] };
	for (const p of all) {
		const marks = milestones.get(p.id) ?? [];
		const running =
			p.startsOn !== null && inWindow({ startsOn: p.startsOn, endsOn: p.endsOn }, win);
		if (running || marks.length) lineup.rows.push({ ...p, milestones: marks });
		else if (p.startsOn) lineup.outside.push(p);
		else lineup.undated.push(p);
	}
	// Undated rows (milestones only) go after the dated ones; SQLite sorts nulls first.
	lineup.rows.sort((a, b) => Number(a.startsOn === null) - Number(b.startsOn === null));
	return lineup;
}
