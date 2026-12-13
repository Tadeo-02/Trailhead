// Pure helpers for the Message Board, shared by server and client code.
import { Marked, type Token, type Tokens } from 'marked';

export const TITLE_MAX = 200;
export const BODY_MAX = 50_000;
export const CATEGORY_MAX = 40;

/** Categories offered when a board has none yet. */
export const STARTER_CATEGORIES = ['Announcement', 'FYI', 'Pitch', 'Question'] as const;

export interface MessageInput {
	title: string;
	body: string;
	categoryId: string | null;
}

export type ParseResult<T> =
	{ ok: true; data: T } | { ok: false; errors: Partial<Record<keyof T, string>> };

function text(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

/** Read and validate the message fields from a submitted form. */
export function parseMessageForm(form: FormData): ParseResult<MessageInput> {
	const title = text(form, 'title');
	const body = text(form, 'body');
	const categoryId = text(form, 'categoryId') || null;

	const errors: Partial<Record<keyof MessageInput, string>> = {};
	if (!title) errors.title = 'Give the message a title.';
	else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters.`;
	if (body.length > BODY_MAX) errors.body = 'This message is too long.';

	if (Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, data: { title, body, categoryId } };
}

/** The raw message fields of a form, to refill it after a validation error. */
export function messageFormValues(form: FormData): Partial<Record<keyof MessageInput, string>> {
	const get = (key: string) => {
		const value = form.get(key);
		return typeof value === 'string' ? value : '';
	};
	return { title: get('title'), body: get('body'), categoryId: get('categoryId') };
}

/** Read and validate a comment body. */
export function parseCommentForm(form: FormData): ParseResult<{ body: string }> {
	const body = text(form, 'body');
	if (!body) return { ok: false, errors: { body: 'Write something first.' } };
	if (body.length > BODY_MAX) return { ok: false, errors: { body: 'This comment is too long.' } };
	return { ok: true, data: { body } };
}

/** Read and validate a category name. */
export function parseCategoryForm(form: FormData): ParseResult<{ name: string }> {
	const name = text(form, 'name');
	if (!name) return { ok: false, errors: { name: 'Give the category a name.' } };
	if (name.length > CATEGORY_MAX)
		return { ok: false, errors: { name: `Keep it under ${CATEGORY_MAX} characters.` } };
	return { ok: true, data: { name } };
}

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const SAFE_URL = /^(https?:|mailto:|\/|#|\.{0,2}\/)/i;

const markdown = new Marked({
	gfm: true,
	breaks: true,
	renderer: {
		// Raw HTML in a message shows as text instead of being rendered.
		html: ({ text }) => escapeHtml(text)
	},
	walkTokens(token: Token) {
		// Only plain web, mail and relative links; anything else (javascript:, data:) goes nowhere.
		if (token.type !== 'link' && token.type !== 'image') return;
		const link = token as Tokens.Link | Tokens.Image;
		if (!SAFE_URL.test(link.href.trim())) link.href = '#';
	}
});

/** Render a message or comment's markdown to HTML that is safe to insert with {@html}. */
export function renderMarkdown(source: string): string {
	return markdown.parse(source, { async: false });
}

/** A one-line plain-text preview of a markdown body. */
export function excerpt(source: string, max = 160): string {
	const plain = source
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
		.replace(/[*_`~]+/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (plain.length <= max) return plain;
	return plain.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

/** Short date for a post or comment, e.g. "Dec 13", with the year only when it isn't this year. */
export function formatPosted(date: Date, now: Date = new Date()): string {
	return date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric'
	});
}
