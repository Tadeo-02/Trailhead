import { error } from '@sveltejs/kit';
import { projects } from '#lib/server/projects.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ params }) => {
	const project = projects.getProject(params.id);
	if (!project) error(404, 'Project not found');
	return { project };
};
