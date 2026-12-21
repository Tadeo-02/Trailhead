import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	addCardComment,
	deleteCard,
	deleteCardComment,
	getBoard,
	getCardDetail,
	moveCard,
	setCardLinks,
	updateCard,
	updateCardComment,
	type CardLinks
} from '#lib/server/cards.ts';
import { formText } from '#lib/server/projects.ts';
import { cardLabel, parseCardForm, parseLabelsForm } from '#lib/cards.ts';
import { parseCommentForm } from '#lib/messages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const found = getCardDetail(db, params.id, params.cardId);
	if (!found) error(404, 'Card not found');
	const board = getBoard(db, params.id);
	const columns = board.map(({ id, name }) => ({ id, name }));
	// The other cards of the project, to pick a parent or a blocker from.
	const others = board
		.flatMap((c) => c.cards)
		.filter((c) => c.id !== found.card.id)
		.map((c) => ({ id: c.id, label: cardLabel(c) }));
	return { ...found, columns, others };
};

function currentBlockers(projectId: string, cardId: string): string[] {
	const found = getCardDetail(db, projectId, cardId);
	if (!found) error(404, 'Card not found');
	return found.blockedBy.map((b) => b.card.id);
}

/** Save links, or answer with what is wrong with them. */
function saveLinks(projectId: string, cardId: string, links: CardLinks) {
	const problem = setCardLinks(db, projectId, cardId, links);
	if (problem) return fail(400, { links: { error: problem } });
	return { links: { saved: true } };
}

export const actions: Actions = {
	update: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseCardForm(form);
		const labels = parseLabelsForm(form);
		if (!parsed.ok || !labels.ok) {
			const errors = { ...(parsed.ok ? {} : parsed.errors), ...(labels.ok ? {} : labels.errors) };
			return fail(400, { update: { errors } });
		}
		if (!updateCard(db, params.id, params.cardId, parsed.data, labels.data.labels))
			error(404, 'Card not found');
		return { update: { saved: true } };
	},
	move: async ({ request, params }) => {
		const form = await request.formData();
		// Moving from the card page puts it at the top of the new column, where it's easy to spot.
		if (!moveCard(db, params.id, params.cardId, formText(form, 'columnId'), 0))
			error(404, 'Card or column not found');
		return { move: { moved: true } };
	},
	setParent: async ({ request, params }) => {
		const form = await request.formData();
		return saveLinks(params.id, params.cardId, { parentId: formText(form, 'parentId') || null });
	},
	addBlocker: async ({ request, params }) => {
		const form = await request.formData();
		const blockerId = formText(form, 'blockerId');
		if (!blockerId) return fail(400, { links: { error: 'Pick a card first.' } });
		const blockerIds = [...currentBlockers(params.id, params.cardId), blockerId];
		return saveLinks(params.id, params.cardId, { blockerIds });
	},
	removeBlocker: async ({ request, params }) => {
		const form = await request.formData();
		const blockerId = formText(form, 'blockerId');
		const blockerIds = currentBlockers(params.id, params.cardId).filter((id) => id !== blockerId);
		return saveLinks(params.id, params.cardId, { blockerIds });
	},
	addComment: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseCommentForm(form);
		if (!parsed.ok) return fail(400, { addComment: { errors: parsed.errors } });
		const comment = addCardComment(db, params.id, params.cardId, parsed.data.body);
		if (!comment) error(404, 'Card not found');
		return { addComment: { added: comment.id } };
	},
	updateComment: async ({ request, params }) => {
		const form = await request.formData();
		const id = formText(form, 'commentId');
		const parsed = parseCommentForm(form);
		if (!parsed.ok) return fail(400, { updateComment: { id, errors: parsed.errors } });
		if (!updateCardComment(db, params.id, params.cardId, id, parsed.data.body))
			error(404, 'Comment not found');
		return { updateComment: { id, saved: true } };
	},
	deleteComment: async ({ request, params }) => {
		const form = await request.formData();
		if (!deleteCardComment(db, params.id, params.cardId, formText(form, 'commentId')))
			error(404, 'Comment not found');
	},
	delete: ({ params }) => {
		if (!deleteCard(db, params.id, params.cardId)) error(404, 'Card not found');
		redirect(303, `/projects/${params.id}/cards`);
	}
};
