// Form action bodies for the project page, written against a store so tests can
// pass one backed by an in-memory database.
import { error, fail } from '@sveltejs/kit';
import { parseHillPlacement } from '#lib/hill.ts';
import type { ProjectStore } from './project-store';

/** Arrange mode's hill chart buttons: `placement` is top, bottom or hidden. */
export function placeHill(store: ProjectStore, id: string, form: FormData) {
	const placement = parseHillPlacement(form.get('placement'));
	if (!placement) return fail(400, { placeHill: { error: 'Pick top, bottom or hidden.' } });
	if (!store.setHillPlacement(id, placement)) error(404, 'Project not found');
	return { placeHill: { placement } };
}
