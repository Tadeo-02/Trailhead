import { error, fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	createCard,
	createColumn,
	deleteColumn,
	ensureBoard,
	getBoard,
	moveCard,
	projectLabels,
	renameColumn,
	shiftColumn
} from '#lib/server/cards.ts';
import { formText } from '#lib/server/projects.ts';
import { fullIndex, labelKey, parseCardForm, parseColumnForm } from '#lib/cards.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	ensureBoard(db, params.id);
	const label = labelKey(url.searchParams.get('label'));
	return {
		columns: getBoard(db, params.id, { label }),
		labels: projectLabels(db, params.id),
		label
	};
};

/**
 * Where a dropped card goes in its whole column. With a label filter on, the board only
 * shows some cards, so the place it was dropped at is counted among those.
 */
function dropIndex(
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

export const actions: Actions = {
	addCard: async ({ request, params }) => {
		const form = await request.formData();
		const columnId = formText(form, 'columnId');
		const parsed = parseCardForm(form);
		if (!parsed.ok) return fail(400, { addCard: { columnId, errors: parsed.errors } });
		if (!createCard(db, params.id, columnId, parsed.data)) error(404, 'Column not found');
		return { addCard: { columnId, added: true } };
	},
	moveCard: async ({ request, params }) => {
		const form = await request.formData();
		const index = Number(formText(form, 'index'));
		if (!Number.isInteger(index) || index < 0) return fail(400, { moveCard: 'Bad position' });
		const cardId = formText(form, 'cardId');
		const columnId = formText(form, 'columnId');
		const label = labelKey(formText(form, 'label'));
		const moved = moveCard(
			db,
			params.id,
			cardId,
			columnId,
			dropIndex(params.id, cardId, columnId, index, label)
		);
		if (!moved) error(404, 'Card or column not found');
		return { moveCard: 'ok' };
	},
	createColumn: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseColumnForm(form);
		if (!parsed.ok) return fail(400, { createColumn: { errors: parsed.errors } });
		createColumn(db, params.id, parsed.data);
		return { createColumn: { added: true } };
	},
	renameColumn: async ({ request, params }) => {
		const form = await request.formData();
		const columnId = formText(form, 'columnId');
		const parsed = parseColumnForm(form);
		if (!parsed.ok) return fail(400, { renameColumn: { columnId, errors: parsed.errors } });
		if (!renameColumn(db, params.id, columnId, parsed.data)) error(404, 'Column not found');
		return { renameColumn: { columnId, saved: true } };
	},
	shiftColumn: async ({ request, params }) => {
		const form = await request.formData();
		const direction = formText(form, 'direction') === 'left' ? -1 : 1;
		if (!shiftColumn(db, params.id, formText(form, 'columnId'), direction))
			error(404, 'Column not found');
		return { shiftColumn: 'ok' };
	},
	deleteColumn: async ({ request, params }) => {
		const form = await request.formData();
		if (!deleteColumn(db, params.id, formText(form, 'columnId'))) error(404, 'Column not found');
		return { deleteColumn: 'ok' };
	}
};
