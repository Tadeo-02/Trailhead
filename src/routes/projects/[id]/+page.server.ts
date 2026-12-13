import { pinFromForm } from '#lib/server/projects.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	pin: ({ request }) => pinFromForm(request)
};
