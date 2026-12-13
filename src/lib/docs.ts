// Pure helpers for Docs & Files, shared by server and client code.
import type { ParseResult } from './messages.ts';

export const TITLE_MAX = 200;
export const BODY_MAX = 200_000;
export const NOTE_MAX = 5_000;
export const FOLDER_NAME_MAX = 80;
export const URL_MAX = 2_000;
/** Largest single upload. The production server also needs BODY_SIZE_LIMIT at least this big. */
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export type DocsItemKind = 'doc' | 'file' | 'link';

function text(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

/** The raw text fields of a form, to refill it after a validation error. */
export function formValues<K extends string>(form: FormData, keys: K[]): Record<K, string> {
	const out = {} as Record<K, string>;
	for (const key of keys) {
		const value = form.get(key);
		out[key] = typeof value === 'string' ? value : '';
	}
	return out;
}

export interface DocInput {
	title: string;
	body: string;
}

/** Read and validate a doc's title and markdown body. */
export function parseDocForm(form: FormData): ParseResult<DocInput> {
	const title = text(form, 'title');
	const body = text(form, 'body');
	const errors: Partial<Record<keyof DocInput, string>> = {};
	if (!title) errors.title = 'Give the doc a title.';
	else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters.`;
	if (body.length > BODY_MAX) errors.body = 'This doc is too long.';
	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { title, body } };
}

/**
 * Turn what someone pasted into a web URL: adds https:// when there's no scheme,
 * and refuses anything that isn't http(s).
 */
export function normalizeUrl(input: string): string | null {
	const raw = input.trim();
	if (!raw) return null;
	const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
	let url: URL;
	try {
		url = new URL(withScheme);
	} catch {
		return null;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
	if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null;
	return url.href;
}

/** Where a link points, named the way people say it ("Google Sheets", "Figma"). */
export function linkSource(href: string): string {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return 'Link';
	}
	const host = url.hostname.replace(/^www\./, '');
	if (host === 'docs.google.com') {
		const kind = url.pathname.split('/')[1];
		const names: Record<string, string> = {
			document: 'Google Docs',
			spreadsheets: 'Google Sheets',
			presentation: 'Google Slides',
			forms: 'Google Forms',
			drawings: 'Google Drawings'
		};
		return names[kind] ?? 'Google Drive';
	}
	const known: [RegExp, string][] = [
		[/(^|\.)drive\.google\.com$/, 'Google Drive'],
		[/(^|\.)figma\.com$/, 'Figma'],
		[/(^|\.)dropbox\.com$/, 'Dropbox'],
		[/(^|\.)notion\.(so|site)$/, 'Notion'],
		[/(^|\.)github\.com$/, 'GitHub'],
		[/(^|\.)gitlab\.com$/, 'GitLab'],
		[/(^|\.)(onedrive\.live\.com|1drv\.ms|sharepoint\.com)$/, 'OneDrive'],
		[/(^|\.)miro\.com$/, 'Miro'],
		[/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
		[/(^|\.)loom\.com$/, 'Loom'],
		[/(^|\.)airtable\.com$/, 'Airtable'],
		[/(^|\.)trello\.com$/, 'Trello']
	];
	for (const [pattern, name] of known) if (pattern.test(host)) return name;
	return host;
}

export interface LinkInput {
	title: string;
	url: string;
	body: string;
}

/** Read and validate an external link. A missing title falls back to where it points. */
export function parseLinkForm(form: FormData): ParseResult<LinkInput> {
	const rawUrl = text(form, 'url');
	const url = normalizeUrl(rawUrl);
	const body = text(form, 'body');
	const errors: Partial<Record<keyof LinkInput, string>> = {};
	if (!rawUrl) errors.url = 'Paste the link.';
	else if (!url || url.length > URL_MAX) errors.url = 'That doesn’t look like a web address.';
	const title = text(form, 'title') || (url ? linkSource(url) : '');
	if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters.`;
	if (body.length > NOTE_MAX) errors.body = 'Keep the note shorter.';
	if (Object.keys(errors).length > 0 || !url) return { ok: false, errors };
	return { ok: true, data: { title, url, body } };
}

export interface FileDetailsInput {
	title: string;
	body: string;
}

/** Read and validate an uploaded file's title and note. */
export function parseFileDetailsForm(form: FormData): ParseResult<FileDetailsInput> {
	const title = text(form, 'title');
	const body = text(form, 'body');
	const errors: Partial<Record<keyof FileDetailsInput, string>> = {};
	if (!title) errors.title = 'Give the file a title.';
	else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters.`;
	if (body.length > NOTE_MAX) errors.body = 'Keep the note shorter.';
	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { title, body } };
}

/** Read and validate a folder name. */
export function parseFolderForm(form: FormData): ParseResult<{ name: string }> {
	const name = text(form, 'name');
	if (!name) return { ok: false, errors: { name: 'Give the folder a name.' } };
	if (name.length > FOLDER_NAME_MAX)
		return { ok: false, errors: { name: `Keep it under ${FOLDER_NAME_MAX} characters.` } };
	return { ok: true, data: { name } };
}

/** A file's title from its name: "Q3 plan.final.pdf" → "Q3 plan.final". */
export function titleFromFileName(name: string): string {
	const base = name.split(/[/\\]/).pop() ?? name;
	const dot = base.lastIndexOf('.');
	const title = (dot > 0 ? base.slice(0, dot) : base).trim() || base.trim() || 'Untitled file';
	return title.slice(0, TITLE_MAX);
}

/** The extension shown on a file tile, e.g. "PDF". Empty when there is none. */
export function fileExtension(name: string): string {
	const dot = name.lastIndexOf('.');
	if (dot <= 0 || dot === name.length - 1) return '';
	return name
		.slice(dot + 1)
		.toUpperCase()
		.slice(0, 5);
}

/** Human file size: 980 B, 12 KB, 3.4 MB. */
export function formatSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	const units = ['KB', 'MB', 'GB'];
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ${units[unit]}`;
}

/** Image types a browser can show safely in an <img> (no SVG: it can carry scripts). */
const PREVIEW_IMAGES = new Set([
	'image/png',
	'image/jpeg',
	'image/gif',
	'image/webp',
	'image/avif'
]);

export function isPreviewableImage(mimeType: string | null | undefined): boolean {
	return !!mimeType && PREVIEW_IMAGES.has(mimeType);
}

/**
 * Types that are safe to open in the browser tab. Everything else downloads,
 * so an uploaded HTML or SVG file can never run script on Trailhead's origin.
 */
export function isInlineSafe(mimeType: string | null | undefined): boolean {
	if (!mimeType) return false;
	return (
		PREVIEW_IMAGES.has(mimeType) ||
		mimeType === 'application/pdf' ||
		mimeType === 'text/plain' ||
		/^(audio|video)\/[\w.+-]+$/.test(mimeType)
	);
}

/** Folder names as a path for menus: "Design / Logos". */
export function folderLabel(path: { name: string }[]): string {
	return path.map((f) => f.name).join(' / ');
}

type Errors = Partial<Record<string, string>>;

/** What the folder page's form actions can send back. */
export interface FolderForm {
	newFolder?: { errors?: Errors; created?: string };
	addLink?: { errors?: Errors; values?: Record<string, string>; added?: string };
	upload?: { error?: string; added?: number };
	renameFolder?: { errors?: Errors; saved?: boolean };
	moveFolder?: { error?: string; saved?: boolean };
}
