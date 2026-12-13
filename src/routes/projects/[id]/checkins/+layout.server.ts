import { error } from '@sveltejs/kit';
import { isToolEnabled } from '#lib/server/projects.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { LayoutServerLoad } from './$types';

// The parent /projects/[id] layout loads the project and 404s if it's missing.
export const load: LayoutServerLoad = ({ params }) => {
	if (!isToolEnabled(params.id, 'checkins'))
		error(404, 'Check-ins is switched off for this project');
	return { today: localIsoDate() };
};
