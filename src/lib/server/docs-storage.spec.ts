import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
	openUpload,
	removeProjectUploads,
	removeUploads,
	saveUpload,
	uploadPath
} from './docs-storage';

describe('upload storage', () => {
	let root: string;
	const projectId = crypto.randomUUID();

	beforeEach(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'uploads-'));
	});
	afterEach(async () => {
		await rm(root, { recursive: true, force: true });
	});

	it('saves, reads back and removes a file', async () => {
		const id = crypto.randomUUID();
		await saveUpload(root, projectId, id, new Blob(['hello']));
		const opened = await openUpload(root, projectId, id);
		expect(opened?.size).toBe(5);
		expect(await new Response(opened!.stream).text()).toBe('hello');
		await removeUploads(root, projectId, [id]);
		expect(await openUpload(root, projectId, id)).toBeUndefined();
	});

	it('removes a whole project folder', async () => {
		await saveUpload(root, projectId, crypto.randomUUID(), new Blob(['a']));
		await removeProjectUploads(root, projectId);
		expect(await readdir(root)).toEqual([]);
	});

	it('refuses ids that could escape the uploads folder', () => {
		expect(() => uploadPath(root, projectId, '../secret')).toThrow();
		expect(() => uploadPath(root, '..', 'x')).toThrow();
	});
});
