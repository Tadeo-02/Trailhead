import { fail, redirect } from '@sveltejs/kit';
import { parseProjectForm, parseToolsForm, projects } from '#lib/server/projects.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const parsed = parseProjectForm(form);
		const tools = parseToolsForm(form);
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: parsed.values, tools });
		const created = projects.createProject(parsed.data, tools);
		redirect(303, `/projects/${created.id}`);
	}
};
