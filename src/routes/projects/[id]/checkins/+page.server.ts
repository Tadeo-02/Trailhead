import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createQuestion, getQuestions, getRecentAnswers } from '#lib/server/checkins.ts';
import { STARTER_QUESTIONS } from '#lib/checkins.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { today } = await parent();
	return {
		questions: getQuestions(db, params.id, today),
		recent: getRecentAnswers(db, params.id, 20)
	};
};

export const actions: Actions = {
	// One click to add one of the suggested questions on an empty page.
	starter: async ({ request, params }) => {
		const form = await request.formData();
		const starter = STARTER_QUESTIONS[Number(form.get('index'))];
		if (!starter) error(400, 'Unknown starter question');
		createQuestion(db, params.id, starter, localIsoDate());
	}
};
