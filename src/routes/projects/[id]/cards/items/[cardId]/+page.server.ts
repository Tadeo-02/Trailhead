import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { deleteCard, moveCard, type Db } from '#lib/server/cards.ts';
import {
	addBlockerAction,
	addCommentAction,
	cardPage,
	deleteCommentAction,
	removeBlockerAction,
	setParentAction,
	updateCardAction,
	updateCommentAction
} from '#lib/server/card-actions.ts';
import { formText } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => cardPage(db, params.id, params.cardId);

type Event = RequestEvent<{ id: string; cardId: string }>;

/** Run a card action from card-actions.ts with this card and the submitted form. */
const on =
	<T>(action: (db: Db, projectId: string, cardId: string, form: FormData) => T) =>
	async ({ request, params }: Event) =>
		action(db, params.id, params.cardId, await request.formData());

export const actions: Actions = {
	update: on(updateCardAction),
	move: async ({ request, params }) => {
		const form = await request.formData();
		// Moving from the card page puts it at the top of the new column, where it's easy to spot.
		if (!moveCard(db, params.id, params.cardId, formText(form, 'columnId'), 0))
			error(404, 'Card or column not found');
		return { move: { moved: true } };
	},
	setParent: on(setParentAction),
	addBlocker: on(addBlockerAction),
	removeBlocker: on(removeBlockerAction),
	addComment: on(addCommentAction),
	updateComment: on(updateCommentAction),
	deleteComment: on(deleteCommentAction),
	delete: ({ params }) => {
		if (!deleteCard(db, params.id, params.cardId)) error(404, 'Card not found');
		redirect(303, `/projects/${params.id}/cards`);
	}
};
