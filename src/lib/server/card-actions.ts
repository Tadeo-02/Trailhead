// Loads and form actions for the Card Table pages, written against a database so tests
// can pass an in-memory one. The route files only hand them the request.
import { error, fail } from '@sveltejs/kit';
import {
	addCardComment,
	deleteCardComment,
	ensureBoard,
	getBoard,
	getCardDetail,
	moveCard,
	projectLabels,
	setCardLinks,
	updateCard,
	updateCardComment,
	type CardLinks,
	type Db
} from './cards';
import { formText } from './project-store';
import { cardLabel, fullIndex, labelKey, parseCardForm, parseLabelsForm } from '#lib/cards.ts';
import { parseCommentForm } from '#lib/messages.ts';

// ---- The board ----

/** The board, filtered by the `label` in the address when there is one. */
export function boardPage(db: Db, projectId: string, url: URL) {
	ensureBoard(db, projectId);
	const label = labelKey(url.searchParams.get('label'));
	return {
		columns: getBoard(db, projectId, { label }),
		labels: projectLabels(db, projectId),
		label
	};
}

/**
 * Where a dropped card goes in its whole column. With a label filter on, the board only
 * shows some cards, so the place it was dropped at is counted among those.
 */
function dropIndex(
	db: Db,
	projectId: string,
	cardId: string,
	columnId: string,
	index: number,
	label: string | null
) {
	if (!label) return index;
	const others = (filter: { label?: string }) =>
		(getBoard(db, projectId, filter).find((c) => c.id === columnId)?.cards ?? [])
			.map((c) => c.id)
			.filter((id) => id !== cardId);
	return fullIndex(others({}), others({ label }), index);
}

/** A card dragged onto a column: `cardId`, `columnId`, `index`, and `label` when filtered. */
export function moveCardAction(db: Db, projectId: string, form: FormData) {
	const index = Number(formText(form, 'index'));
	if (!Number.isInteger(index) || index < 0) return fail(400, { moveCard: 'Bad position' });
	const cardId = formText(form, 'cardId');
	const columnId = formText(form, 'columnId');
	const label = labelKey(formText(form, 'label'));
	const at = dropIndex(db, projectId, cardId, columnId, index, label);
	if (!moveCard(db, projectId, cardId, columnId, at)) error(404, 'Card or column not found');
	return { moveCard: 'ok' };
}

// ---- One card's page ----

/** A card with its labels, links and comments, the columns, and the cards it can link to. */
export function cardPage(db: Db, projectId: string, cardId: string) {
	const found = getCardDetail(db, projectId, cardId);
	if (!found) error(404, 'Card not found');
	const board = getBoard(db, projectId);
	const columns = board.map(({ id, name }) => ({ id, name }));
	// The other cards of the project, to pick a parent or a blocker from.
	const others = board
		.flatMap((c) => c.cards)
		.filter((c) => c.id !== found.card.id)
		.map((c) => ({ id: c.id, label: cardLabel(c) }));
	return { ...found, columns, others };
}

/** The card form: its fields and its labels, saved together. */
export function updateCardAction(db: Db, projectId: string, cardId: string, form: FormData) {
	const parsed = parseCardForm(form);
	const labels = parseLabelsForm(form);
	if (!parsed.ok || !labels.ok) {
		const errors = { ...(parsed.ok ? {} : parsed.errors), ...(labels.ok ? {} : labels.errors) };
		return fail(400, { update: { errors } });
	}
	if (!updateCard(db, projectId, cardId, parsed.data, labels.data.labels))
		error(404, 'Card not found');
	return { update: { saved: true } };
}

/** Save links, or answer with what is wrong with them. */
function saveLinks(db: Db, projectId: string, cardId: string, links: CardLinks) {
	const problem = setCardLinks(db, projectId, cardId, links);
	if (problem) return fail(400, { links: { error: problem } });
	return { links: { saved: true } };
}

function currentBlockers(db: Db, projectId: string, cardId: string): string[] {
	const found = getCardDetail(db, projectId, cardId);
	if (!found) error(404, 'Card not found');
	return found.blockedBy.map((b) => b.card.id);
}

/** "Part of": the form's `parentId`, or none when it is empty. */
export function setParentAction(db: Db, projectId: string, cardId: string, form: FormData) {
	return saveLinks(db, projectId, cardId, { parentId: formText(form, 'parentId') || null });
}

/** Add the form's `blockerId` to the card's blockers. */
export function addBlockerAction(db: Db, projectId: string, cardId: string, form: FormData) {
	const blockerId = formText(form, 'blockerId');
	if (!blockerId) return fail(400, { links: { error: 'Pick a card first.' } });
	const blockerIds = [...currentBlockers(db, projectId, cardId), blockerId];
	return saveLinks(db, projectId, cardId, { blockerIds });
}

/** Take the form's `blockerId` off the card's blockers. */
export function removeBlockerAction(db: Db, projectId: string, cardId: string, form: FormData) {
	const blockerId = formText(form, 'blockerId');
	const blockerIds = currentBlockers(db, projectId, cardId).filter((id) => id !== blockerId);
	return saveLinks(db, projectId, cardId, { blockerIds });
}

export function addCommentAction(db: Db, projectId: string, cardId: string, form: FormData) {
	const parsed = parseCommentForm(form);
	if (!parsed.ok) return fail(400, { addComment: { errors: parsed.errors } });
	const comment = addCardComment(db, projectId, cardId, parsed.data.body);
	if (!comment) error(404, 'Card not found');
	return { addComment: { added: comment.id } };
}

export function updateCommentAction(db: Db, projectId: string, cardId: string, form: FormData) {
	const id = formText(form, 'commentId');
	const parsed = parseCommentForm(form);
	if (!parsed.ok) return fail(400, { updateComment: { id, errors: parsed.errors } });
	if (!updateCardComment(db, projectId, cardId, id, parsed.data.body))
		error(404, 'Comment not found');
	return { updateComment: { id, saved: true } };
}

export function deleteCommentAction(db: Db, projectId: string, cardId: string, form: FormData) {
	if (!deleteCardComment(db, projectId, cardId, formText(form, 'commentId')))
		error(404, 'Comment not found');
	return { deleteComment: { deleted: true } };
}
