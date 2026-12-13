import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { deleteCard, getBoard, getCard, moveCard, updateCard } from '#lib/server/cards.ts';
import { formText } from '#lib/server/projects.ts';
import { parseCardForm } from '#lib/cards.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const found = getCard(db, params.id, params.cardId);
	if (!found) error(404, 'Card not found');
	const columns = getBoard(db, params.id).map(({ id, name }) => ({ id, name }));
	return { ...found, columns };
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseCardForm(form);
		if (!parsed.ok) return fail(400, { update: { errors: parsed.errors } });
		if (!updateCard(db, params.id, params.cardId, parsed.data)) error(404, 'Card not found');
		return { update: { saved: true } };
	},
	move: async ({ request, params }) => {
		const form = await request.formData();
		// Moving from the card page puts it at the top of the new column, where it's easy to spot.
		if (!moveCard(db, params.id, params.cardId, formText(form, 'columnId'), 0))
			error(404, 'Card or column not found');
		return { move: { moved: true } };
	},
	delete: ({ params }) => {
		if (!deleteCard(db, params.id, params.cardId)) error(404, 'Card not found');
		redirect(303, `/projects/${params.id}/cards`);
	}
};
