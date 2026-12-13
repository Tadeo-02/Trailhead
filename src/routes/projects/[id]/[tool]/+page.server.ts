import { error } from '@sveltejs/kit';
import { getTool, isToolKey } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

// Placeholder for tools that aren't built yet. A tool's own route folder
// (e.g. projects/[id]/todos) takes precedence over this one.
export const load: PageServerLoad = async ({ params, parent }) => {
	const { project } = await parent();
	if (!isToolKey(params.tool)) error(404, 'Not found');
	const tool = project.tools.find((t) => t.key === params.tool);
	if (!tool?.enabled) error(404, `${getTool(params.tool).name} is switched off for this project`);
	return { tool: getTool(params.tool) };
};
