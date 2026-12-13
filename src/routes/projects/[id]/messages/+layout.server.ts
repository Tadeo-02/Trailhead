import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getCategories } from '#lib/server/messages.ts';
import { isToolEnabled } from '#lib/server/projects.ts';
import type { LayoutServerLoad } from './$types';

// The parent /projects/[id] layout loads the project and 404s if it's missing.
export const load: LayoutServerLoad = ({ params }) => {
	if (!isToolEnabled(params.id, 'messages'))
		error(404, 'Message Board is switched off for this project');
	return { categories: getCategories(db, params.id) };
};
