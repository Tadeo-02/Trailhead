import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	deleteAnswer,
	deleteQuestion,
	getAnswers,
	getQuestion,
	saveAnswer,
	setPaused
} from '#lib/server/checkins.ts';
import { latestAsked, nextAsked, parseAnswerForm } from '#lib/checkins.ts';
import { formText } from '#lib/server/projects.ts';
import { localIsoDate } from '#lib/todos.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { today } = await parent();
	const question = getQuestion(db, params.id, params.questionId);
	if (!question) error(404, 'Check-in not found');
	const answers = getAnswers(db, question.id);
	const latest = question.paused ? null : latestAsked(question, today);
	return {
		question,
		answers,
		// The day the composer answers: the latest day asked, unless that's answered already.
		dueOn: latest && !answers.some((a) => a.askedOn === latest) ? latest : null,
		nextOn: question.paused ? null : nextAsked(question, today)
	};
};

export const actions: Actions = {
	answer: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseAnswerForm(form);
		if (!parsed.ok)
			return fail(400, { answer: { error: parsed.errors.body ?? parsed.errors.askedOn } });
		const result = saveAnswer(db, params.id, params.questionId, parsed.data, localIsoDate());
		if (!result.ok) {
			if (result.reason === 'not-found') error(404, 'Check-in not found');
			return fail(400, { answer: { error: "This question wasn't asked that day." } });
		}
		return { answer: { saved: result.answer.id } };
	},
	edit: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseAnswerForm(form);
		const askedOn = formText(form, 'askedOn');
		if (!parsed.ok) return fail(400, { edit: { askedOn, errors: parsed.errors } });
		const result = saveAnswer(db, params.id, params.questionId, parsed.data, localIsoDate());
		if (!result.ok) error(404, 'Answer not found');
		return { edit: { askedOn, saved: true } };
	},
	deleteAnswer: async ({ request, params }) => {
		const form = await request.formData();
		const id = formText(form, 'answerId');
		if (!deleteAnswer(db, params.id, params.questionId, id)) error(404, 'Answer not found');
	},
	pause: ({ params }) => {
		if (!setPaused(db, params.id, params.questionId, true, localIsoDate()))
			error(404, 'Check-in not found');
	},
	resume: ({ params }) => {
		if (!setPaused(db, params.id, params.questionId, false, localIsoDate()))
			error(404, 'Check-in not found');
	},
	delete: ({ params }) => {
		if (!deleteQuestion(db, params.id, params.questionId)) error(404, 'Check-in not found');
		redirect(303, `/projects/${params.id}/checkins`);
	}
};
