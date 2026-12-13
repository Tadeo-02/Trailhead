// Uploaded files live on local disk, one folder per project: <root>/<projectId>/<itemId>.
// The database keeps only their name, type and size (see docsItem in schema.ts).
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

const ID = /^[\w-]+$/;

/** Where an item's bytes are stored. Ids are UUIDs; anything else is refused. */
export function uploadPath(root: string, projectId: string, itemId: string): string {
	if (!ID.test(projectId) || !ID.test(itemId)) throw new Error('Invalid upload id');
	return path.join(root, projectId, itemId);
}

export async function saveUpload(
	root: string,
	projectId: string,
	itemId: string,
	file: Blob
): Promise<void> {
	const target = uploadPath(root, projectId, itemId);
	await mkdir(path.dirname(target), { recursive: true });
	await writeFile(target, Readable.fromWeb(file.stream() as never));
}

/** A stream of the stored bytes and their size, or undefined if the file is missing. */
export async function openUpload(
	root: string,
	projectId: string,
	itemId: string
): Promise<{ stream: ReadableStream; size: number } | undefined> {
	const target = uploadPath(root, projectId, itemId);
	try {
		const { size } = await stat(target);
		return { stream: Readable.toWeb(createReadStream(target)) as ReadableStream, size };
	} catch {
		return undefined;
	}
}

export async function removeUploads(
	root: string,
	projectId: string,
	itemIds: string[]
): Promise<void> {
	await Promise.all(itemIds.map((id) => rm(uploadPath(root, projectId, id), { force: true })));
}

/** Remove every upload of a project, when the project itself is deleted. */
export async function removeProjectUploads(root: string, projectId: string): Promise<void> {
	if (!ID.test(projectId)) throw new Error('Invalid upload id');
	await rm(path.join(root, projectId), { recursive: true, force: true });
}
