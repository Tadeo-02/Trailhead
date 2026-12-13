import { db } from '#lib/server/db/index.ts';
import { createCategory, getCategories, getMessages } from '#lib/server/messages.ts';
import { STARTER_CATEGORIES } from '#lib/messages.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, parent }) => {
	const { categories } = await parent();
	const wanted = url.searchParams.get('category');
	const category = categories.find((c) => c.id === wanted) ?? null;
	return {
		category,
		messages: getMessages(db, params.id, { categoryId: category?.id })
	};
};

export const actions: Actions = {
	// One click to get the usual categories on a board that has none.
	starterCategories: ({ params }) => {
		if (getCategories(db, params.id).length === 0) {
			for (const name of STARTER_CATEGORIES) createCategory(db, params.id, name);
		}
	}
};
