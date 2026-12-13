import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getQuestion, updateQuestion } from '#lib/server/checkins.ts';
import { parseQuestionForm, questionFormValues } from '#lib/checkins.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const question = getQuestion(db, params.id, params.questionId);
	if (!question) error(404, 'Check-in not found');
	return { question };
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseQuestionForm(form);
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: questionFormValues(form) });
		if (!updateQuestion(db, params.id, params.questionId, parsed.data, localIsoDate()))
			error(404, 'Check-in not found');
		redirect(303, `/projects/${params.id}/checkins/${params.questionId}`);
	}
};
