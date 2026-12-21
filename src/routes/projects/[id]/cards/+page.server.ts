import { error, fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	createCard,
	createColumn,
	deleteColumn,
	renameColumn,
	shiftColumn
} from '#lib/server/cards.ts';
import { boardPage, moveCardAction } from '#lib/server/card-actions.ts';
import { formText } from '#lib/server/projects.ts';
import { parseCardForm, parseColumnForm } from '#lib/cards.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => boardPage(db, params.id, url);

export const actions: Actions = {
	addCard: async ({ request, params }) => {
		const form = await request.formData();
		const columnId = formText(form, 'columnId');
		const parsed = parseCardForm(form);
		if (!parsed.ok) return fail(400, { addCard: { columnId, errors: parsed.errors } });
		if (!createCard(db, params.id, columnId, parsed.data)) error(404, 'Column not found');
		return { addCard: { columnId, added: true } };
	},
	moveCard: async ({ request, params }) => moveCardAction(db, params.id, await request.formData()),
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
