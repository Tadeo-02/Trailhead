import { error } from '@sveltejs/kit';
import { UPLOADS_DIR } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { getItem } from '#lib/server/docs.ts';
import { openUpload } from '#lib/server/docs-storage.ts';
import { isToolEnabled } from '#lib/server/projects.ts';
import { isInlineSafe } from '#lib/docs.ts';
import type { RequestHandler } from './$types';

/** The uploaded bytes. Opens in the tab for safe types; `?download` (or any other type) saves it. */
export const GET: RequestHandler = async ({ params, url }) => {
	if (!isToolEnabled(params.id, 'docs')) error(404, 'Not found');
	const item = getItem(db, params.id, params.itemId);
	if (!item || item.kind !== 'file') error(404, 'Not found');
	const stored = await openUpload(UPLOADS_DIR, params.id, item.id);
	if (!stored) error(404, 'The file is missing from the uploads folder');

	const inline = !url.searchParams.has('download') && isInlineSafe(item.mimeType);
	const name = item.fileName ?? item.title;
	const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
	return new Response(stored.stream, {
		headers: {
			'content-type': inline ? item.mimeType! : 'application/octet-stream',
			'content-length': String(stored.size),
			'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`,
			'x-content-type-options': 'nosniff',
			'cache-control': 'private, max-age=0, must-revalidate'
		}
	});
};
