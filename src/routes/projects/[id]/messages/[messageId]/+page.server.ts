import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	addComment,
	deleteComment,
	deleteMessage,
	getMessage,
	updateComment
} from '#lib/server/messages.ts';
import { markMessageRead } from '#lib/server/hey.ts';
import { parseCommentForm } from '#lib/messages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const msg = getMessage(db, params.id, params.messageId);
	if (!msg) error(404, 'Message not found');
	// Seeing the thread clears its comments from Hey!.
	markMessageRead(db, msg.id);
	return { message: msg };
};

function commentId(form: FormData): string {
	const value = form.get('commentId');
	return typeof value === 'string' ? value : '';
}

export const actions: Actions = {
	addComment: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseCommentForm(form);
		if (!parsed.ok) {
			return fail(400, { addComment: { errors: parsed.errors } });
		}
		const comment = addComment(db, params.id, params.messageId, parsed.data.body);
		if (!comment) error(404, 'Message not found');
		return { addComment: { added: comment.id } };
	},
	updateComment: async ({ request, params }) => {
		const form = await request.formData();
		const id = commentId(form);
		const parsed = parseCommentForm(form);
		if (!parsed.ok) {
			return fail(400, { updateComment: { id, errors: parsed.errors } });
		}
		if (!updateComment(db, params.id, params.messageId, id, parsed.data.body))
			error(404, 'Comment not found');
		return { updateComment: { id, saved: true } };
	},
	deleteComment: async ({ request, params }) => {
		const form = await request.formData();
		if (!deleteComment(db, params.id, params.messageId, commentId(form)))
			error(404, 'Comment not found');
	},
	delete: ({ params }) => {
		if (!deleteMessage(db, params.id, params.messageId)) error(404, 'Message not found');
		redirect(303, `/projects/${params.id}/messages`);
	}
};
