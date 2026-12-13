import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
	it('lowercases and hyphenates', () => {
		expect(slugify('Website Redesign 2027')).toBe('website-redesign-2027');
	});

	it('strips accents and punctuation', () => {
		expect(slugify('  Café — Launch!  ')).toBe('cafe-launch');
	});
});
