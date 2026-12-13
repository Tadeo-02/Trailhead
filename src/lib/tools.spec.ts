import { describe, expect, it } from 'vitest';
import { TOOL_KEYS, mergeToolOrder, moveTool, orderTools, type ToolKey } from './tools';

describe('orderTools', () => {
	it('uses the catalog order when nothing is saved', () => {
		expect(orderTools(new Map())).toEqual(TOOL_KEYS);
	});

	it('puts saved positions first and unplaced tools after, in catalog order', () => {
		const saved = new Map<ToolKey, number | null>([
			['cards', 0],
			['docs', 1],
			['todos', null]
		]);
		expect(orderTools(saved).slice(0, 4)).toEqual(['cards', 'docs', 'todos', 'messages']);
	});
});

describe('mergeToolOrder', () => {
	const full: ToolKey[] = ['todos', 'messages', 'chat', 'docs'];

	it('reorders the visible tools around hidden ones', () => {
		expect(mergeToolOrder(full, ['docs', 'todos', 'messages'])).toEqual([
			'docs',
			'todos',
			'chat',
			'messages'
		]);
	});

	it('ignores unknown and repeated keys and keeps unnamed ones in place', () => {
		expect(mergeToolOrder(full, ['docs', 'nope', 'docs', 'todos'])).toEqual([
			'docs',
			'messages',
			'chat',
			'todos'
		]);
	});
});

describe('moveTool', () => {
	it('swaps with a neighbor and ignores moves off the ends', () => {
		expect(moveTool(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
		expect(moveTool(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
		expect(moveTool(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
		expect(moveTool(['a', 'b', 'c'], 'x', 1)).toEqual(['a', 'b', 'c']);
	});
});
