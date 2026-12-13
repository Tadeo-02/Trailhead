import { error, fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createCategory, deleteCategory, renameCategory } from '#lib/server/messages.ts';
import { parseCategoryForm } from '#lib/messages.ts';
import type { Actions } from './$types';

function categoryId(form: FormData): string {
	const value = form.get('categoryId');
	return typeof value === 'string' ? value : '';
}

export const actions: Actions = {
	create: async ({ request, params }) => {
		const form = await request.formData();
		const parsed = parseCategoryForm(form);
		if (!parsed.ok) return fail(400, { create: { errors: parsed.errors } });
		createCategory(db, params.id, parsed.data.name);
		return { create: { added: true } };
	},
	rename: async ({ request, params }) => {
		const form = await request.formData();
		const id = categoryId(form);
		const parsed = parseCategoryForm(form);
		if (!parsed.ok) return fail(400, { rename: { id, errors: parsed.errors } });
		if (!renameCategory(db, params.id, id, parsed.data.name)) error(404, 'Category not found');
		return { rename: { id, saved: true } };
	},
	delete: async ({ request, params }) => {
		const form = await request.formData();
		if (!deleteCategory(db, params.id, categoryId(form))) error(404, 'Category not found');
	}
};
