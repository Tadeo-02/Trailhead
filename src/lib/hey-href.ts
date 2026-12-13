import { resolve } from '$app/paths';
import type { HeyTarget } from './hey.ts';

/** The page a Hey! notification opens. */
export function heyHref(target: HeyTarget): string {
	switch (target.type) {
		case 'todo':
			return resolve('/projects/[id]/todos/items/[todoId]', {
				id: target.projectId,
				todoId: target.todoId
			});
		case 'entry':
			return resolve('/projects/[id]/schedule/[entryId]', {
				id: target.projectId,
				entryId: target.entryId
			});
		case 'message': {
			const href = resolve('/projects/[id]/messages/[messageId]', {
				id: target.projectId,
				messageId: target.messageId
			});
			return target.commentId ? `${href}#comment-${target.commentId}` : href;
		}
		case 'checkin':
			return resolve('/projects/[id]/checkins/[questionId]', {
				id: target.projectId,
				questionId: target.questionId
			});
	}
}
