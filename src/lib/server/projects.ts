import { error } from '@sveltejs/kit';
import { db } from './db';
import { createProjectStore, formText } from './project-store';
import type { ToolKey } from '../tools';

export * from './project-store';

/** Project queries bound to the app's database. */
export const projects = createProjectStore(db);

export const isToolEnabled = (id: string, tool: ToolKey) => projects.isToolEnabled(id, tool);

/** Shared form action body for the pin/unpin buttons. */
export async function pinFromForm(request: Request) {
	const form = await request.formData();
	const id = formText(form, 'id');
	const pinned = form.get('pinned') === 'true';
	if (!projects.setPinned(id, pinned)) error(404, 'Project not found');
	return { pinned };
}
