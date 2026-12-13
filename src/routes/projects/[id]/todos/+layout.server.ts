import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { project } from '#lib/server/db/schema.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ params }) => {
	const found = db
		.select({ id: project.id, name: project.name })
		.from(project)
		.where(eq(project.id, params.id))
		.get();
	if (!found) error(404, 'Project not found');
	return { project: found, today: localIsoDate() };
};
