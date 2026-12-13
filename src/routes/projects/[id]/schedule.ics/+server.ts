import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { buildCalendar } from '#lib/server/ical.ts';
import { projects } from '#lib/server/projects.ts';
import { getAllEntries, getDueTodos } from '#lib/server/schedule.ts';
import type { RequestHandler } from './$types';

// iCal feed of a project's events, milestones and to-do due dates. Subscribe to
// this URL from a calendar app; it refreshes on the app's own schedule.
export const GET: RequestHandler = ({ params, url }) => {
	const project = projects.getProject(params.id);
	if (!project) error(404, 'Project not found');
	if (!project.tools.find((t) => t.key === 'schedule')?.enabled) {
		error(404, 'Schedule is switched off for this project');
	}

	const body = buildCalendar({
		projectId: project.id,
		projectName: project.name,
		projectStartsOn: project.startsOn,
		projectEndsOn: project.endsOn,
		entries: getAllEntries(db, project.id),
		todos: getDueTodos(db, project.id),
		origin: url.origin
	});
	const download = url.searchParams.has('download');
	return new Response(body, {
		headers: {
			'content-type': 'text/calendar; charset=utf-8',
			'cache-control': 'no-cache',
			...(download && { 'content-disposition': 'attachment; filename="schedule.ics"' })
		}
	});
};
