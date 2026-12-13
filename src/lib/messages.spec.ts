import { describe, expect, it } from 'vitest';
import {
	excerpt,
	parseCategoryForm,
	parseCommentForm,
	parseMessageForm,
	renderMarkdown
} from './messages';

function form(fields: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}

describe('message forms', () => {
	it('trims fields and treats a blank category as none', () => {
		expect(parseMessageForm(form({ title: ' Kickoff ', body: ' Hello ', categoryId: '' }))).toEqual(
			{ ok: true, data: { title: 'Kickoff', body: 'Hello', categoryId: null } }
		);
	});

	it('requires a title, a comment body and a category name', () => {
		expect(parseMessageForm(form({ title: '  ', body: 'x' })).ok).toBe(false);
		expect(parseCommentForm(form({ body: ' ' })).ok).toBe(false);
		expect(parseCategoryForm(form({ name: '' })).ok).toBe(false);
		expect(parseCategoryForm(form({ name: 'x'.repeat(41) })).ok).toBe(false);
	});
});

describe('markdown', () => {
	it('renders common markdown', () => {
		const html = renderMarkdown('# Plan\n\n- **one**\n- [two](https://example.com)');
		expect(html).toContain('<h1>Plan</h1>');
		expect(html).toContain('<strong>one</strong>');
		expect(html).toContain('<a href="https://example.com">two</a>');
	});

	it('shows raw HTML as text', () => {
		const html = renderMarkdown('Hi <script>alert(1)</script> <img src=x onerror=alert(1)>');
		expect(html).not.toContain('<script');
		expect(html).not.toContain('<img');
		expect(html).toContain('&lt;script&gt;');
	});

	it('neutralizes unsafe link targets', () => {
		const html = renderMarkdown('[x](javascript:alert(1)) ![y](data:text/html,hi)');
		expect(html).not.toContain('javascript:');
		expect(html).not.toContain('data:');
	});

	it('makes a plain-text excerpt', () => {
		expect(excerpt('## Hello\n\nSome **bold** and a [link](https://x.y).')).toBe(
			'Hello Some bold and a link.'
		);
		expect(excerpt('word '.repeat(50), 20)).toBe('word word word word…');
	});
});
