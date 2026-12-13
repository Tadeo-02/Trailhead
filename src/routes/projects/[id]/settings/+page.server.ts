import { fail, redirect } from '@sveltejs/kit';
import { UPLOADS_DIR } from '$app/env/private';
import { removeProjectUploads } from '#lib/server/docs-storage.ts';
import { parseProjectForm, parseToolsForm, projects } from '#lib/server/projects.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	details: async ({ request, params }) => {
		const parsed = parseProjectForm(await request.formData());
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: parsed.values });
		projects.updateProject(params.id, parsed.data);
		return { saved: 'details' as const };
	},
	tools: async ({ request, params }) => {
		projects.setTools(params.id, parseToolsForm(await request.formData()));
		return { saved: 'tools' as const };
	},
	delete: async ({ params }) => {
		projects.deleteProject(params.id);
		// Docs & Files keeps uploads on disk, outside the database.
		await removeProjectUploads(UPLOADS_DIR, params.id);
		redirect(303, '/');
	}
};
