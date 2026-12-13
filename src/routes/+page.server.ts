import { pinFromForm, projects } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const all = projects.listProjects();
	return {
		pinned: all.filter((p) => p.pinned),
		others: all.filter((p) => !p.pinned)
	};
};

export const actions: Actions = {
	pin: ({ request }) => pinFromForm(request)
};
