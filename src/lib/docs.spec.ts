import { describe, expect, it } from 'vitest';
import {
	fileExtension,
	formatSize,
	isInlineSafe,
	linkSource,
	normalizeUrl,
	parseDocForm,
	parseFolderForm,
	parseLinkForm,
	titleFromFileName
} from './docs';

function fd(values: Record<string, string>): FormData {
	const form = new FormData();
	for (const [k, v] of Object.entries(values)) form.set(k, v);
	return form;
}

describe('normalizeUrl', () => {
	it('adds https to a bare address', () => {
		expect(normalizeUrl('figma.com/file/abc')).toBe('https://figma.com/file/abc');
	});
	it('keeps http and https links', () => {
		expect(normalizeUrl(' http://example.com/a?b=1 ')).toBe('http://example.com/a?b=1');
	});
	it('refuses other schemes and junk', () => {
		expect(normalizeUrl('javascript:alert(1)')).toBeNull();
		expect(normalizeUrl('data:text/html,hi')).toBeNull();
		expect(normalizeUrl('not a link')).toBeNull();
		expect(normalizeUrl('')).toBeNull();
	});
});

describe('linkSource', () => {
	it('names Google files by their app', () => {
		expect(linkSource('https://docs.google.com/spreadsheets/d/1/edit')).toBe('Google Sheets');
		expect(linkSource('https://docs.google.com/document/d/1/edit')).toBe('Google Docs');
		expect(linkSource('https://drive.google.com/drive/folders/1')).toBe('Google Drive');
	});
	it('names well-known tools and falls back to the host', () => {
		expect(linkSource('https://www.figma.com/design/abc')).toBe('Figma');
		expect(linkSource('https://github.com/a/b')).toBe('GitHub');
		expect(linkSource('https://www.example.org/x')).toBe('example.org');
	});
});

describe('parseLinkForm', () => {
	it('fills in a missing title from the link', () => {
		const parsed = parseLinkForm(fd({ url: 'figma.com/design/x', title: '', body: '' }));
		expect(parsed).toEqual({
			ok: true,
			data: { title: 'Figma', url: 'https://figma.com/design/x', body: '' }
		});
	});
	it('rejects an unsafe link', () => {
		const parsed = parseLinkForm(fd({ url: 'javascript:alert(1)' }));
		expect(parsed.ok).toBe(false);
	});
});

describe('form parsing', () => {
	it('needs a doc title', () => {
		expect(parseDocForm(fd({ title: ' ', body: 'x' })).ok).toBe(false);
		expect(parseDocForm(fd({ title: 'Plan', body: ' # Hi ' }))).toEqual({
			ok: true,
			data: { title: 'Plan', body: '# Hi' }
		});
	});
	it('needs a folder name', () => {
		expect(parseFolderForm(fd({ name: '' })).ok).toBe(false);
		expect(parseFolderForm(fd({ name: 'Logos' }))).toEqual({ ok: true, data: { name: 'Logos' } });
	});
});

describe('file helpers', () => {
	it('titles a file after its name without the extension', () => {
		expect(titleFromFileName('Q3 plan.final.pdf')).toBe('Q3 plan.final');
		expect(titleFromFileName('.env')).toBe('.env');
		expect(titleFromFileName('README')).toBe('README');
	});
	it('shows the extension in capitals', () => {
		expect(fileExtension('photo.jpeg')).toBe('JPEG');
		expect(fileExtension('Makefile')).toBe('');
	});
	it('formats sizes', () => {
		expect(formatSize(980)).toBe('980 B');
		expect(formatSize(1536)).toBe('1.5 KB');
		expect(formatSize(12 * 1024 * 1024)).toBe('12 MB');
	});
	it('only opens safe types in the browser', () => {
		expect(isInlineSafe('image/png')).toBe(true);
		expect(isInlineSafe('application/pdf')).toBe(true);
		expect(isInlineSafe('image/svg+xml')).toBe(false);
		expect(isInlineSafe('text/html')).toBe(false);
		expect(isInlineSafe(null)).toBe(false);
	});
});
