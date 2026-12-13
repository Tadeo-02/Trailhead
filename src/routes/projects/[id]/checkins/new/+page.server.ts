import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createQuestion } from '#lib/server/checkins.ts';
import { parseQuestionForm, questionFormValues } from '#lib/checkins.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseQuestionForm(form);
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: questionFormValues(form) });
		const question = createQuestion(db, params.id, parsed.data, localIsoDate());
		redirect(303, `/projects/${params.id}/checkins/${question.id}`);
	}
};
