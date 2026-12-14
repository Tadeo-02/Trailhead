import { error } from '@sveltejs/kit';
import { isToolEnabled } from '#lib/server/projects.ts';
import type { LayoutServerLoad } from './$types';

// The parent /projects/[id] layout loads the project and 404s if it's missing.
export const load: LayoutServerLoad = ({ params }) => {
	if (!isToolEnabled(params.id, 'history'))
		error(404, 'Version history is switched off for this project');
};
