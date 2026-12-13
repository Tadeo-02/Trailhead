// Form actions for the hill chart, shared by the project page and the hill history page.
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { db } from './db';
import { addToHill, moveOnHill, removeFromHill } from './hill';
import { parsePosition } from '#lib/hill.ts';

type Event = RequestEvent<{ id: string }>;

function listIdOf(form: FormData): string {
	const value = form.get('listId');
	return typeof value === 'string' ? value : '';
}

/** Put the form's `listId` on the hill, at the foot unless `position` says otherwise. */
export async function hillAddAction({ request, params }: Event) {
	const form = await request.formData();
	const listId = listIdOf(form);
	if (!listId) return fail(400, { hill: { error: 'Pick a list to put on the hill.' } });
	if (!addToHill(db, params.id, listId, parsePosition(form.get('position')) ?? 0)) {
		error(404, 'List not found or already on the hill');
	}
	return { hill: { added: listId } };
}

/** Move the form's `listId` to `position`. */
export async function hillMoveAction({ request, params }: Event) {
	const form = await request.formData();
	const listId = listIdOf(form);
	const position = parsePosition(form.get('position'));
	if (position === undefined) return fail(400, { hill: { error: 'Position must be 0–100.' } });
	if (!moveOnHill(db, params.id, listId, position)) error(404, 'List is not on the hill');
	return { hill: { moved: listId, position } };
}

/** Take the form's `listId` off the hill. */
export async function hillRemoveAction({ request, params }: Event) {
	const form = await request.formData();
	if (!removeFromHill(db, params.id, listIdOf(form))) error(404, 'List is not on the hill');
	return { hill: { removed: true } };
}

export const hillActions = {
	hillAdd: hillAddAction,
	hillMove: hillMoveAction,
	hillRemove: hillRemoveAction
};
