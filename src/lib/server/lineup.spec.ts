import { beforeEach, describe, expect, it } from 'vitest';
import { project, projectTool } from './db/schema';
import { createTestDb } from './db/test-db';
import { getLineup } from './lineup';
import { createEntry } from './schedule';
import type { Db } from './todos';
import { lineupWindow } from '#lib/lineup.ts';

const win = lineupWindow('2026-12-06', 4); // Dec 6 – Jan 2

describe('lineup data', () => {
	let db: Db;
	const add = (name: string, startsOn: string | null = null, endsOn: string | null = null) =>
		db.insert(project).values({ name, startsOn, endsOn }).returning().get().id;
	const milestone = (projectId: string, title: string, startsOn: string) =>
		createEntry(db, projectId, {
			kind: 'milestone',
			title,
			notes: null,
			startsOn,
			endsOn: null,
			startTime: null,
			endTime: null
		});

	beforeEach(async () => {
		db = await createTestDb();
	});

	it('sorts projects into rows, outside and undated', () => {
		add('Later', '2026-12-20', null);
		add('Sooner', '2026-11-01', '2026-12-10');
		add('Past', '2026-01-01', '2026-02-01');
		add('Someday');
		const lineup = getLineup(db, win);
		expect(lineup.rows.map((r) => r.name)).toEqual(['Sooner', 'Later']);
		expect(lineup.outside.map((r) => r.name)).toEqual(['Past']);
		expect(lineup.undated.map((r) => r.name)).toEqual(['Someday']);
	});

	it('adds milestones in the window, and rows for undated projects that have them', () => {
		const site = add('Site', '2026-12-01', '2027-02-01');
		const notes = add('Notes');
		milestone(site, 'Launch', '2026-12-18');
		milestone(site, 'Way later', '2027-01-20');
		db.insert(project).values({ name: 'x' }).run();
		createEntry(db, notes, {
			kind: 'event',
			title: 'Not a milestone',
			notes: null,
			startsOn: '2026-12-10',
			endsOn: null,
			startTime: null,
			endTime: null
		});
		milestone(notes, 'Draft due', '2026-12-09');

		const lineup = getLineup(db, win);
		expect(lineup.rows.map((r) => [r.name, r.milestones.map((m) => m.title)])).toEqual([
			['Site', ['Launch']],
			['Notes', ['Draft due']]
		]);
	});

	it('skips milestones when the Schedule is switched off', () => {
		const site = add('Site', '2026-12-01', '2026-12-31');
		milestone(site, 'Launch', '2026-12-18');
		db.insert(projectTool).values({ projectId: site, tool: 'schedule', enabled: false }).run();
		expect(getLineup(db, win).rows[0].milestones).toEqual([]);
	});
});
