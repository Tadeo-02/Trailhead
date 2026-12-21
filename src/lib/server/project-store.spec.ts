import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as drizzleKit from 'drizzle-kit/api';
import { beforeEach, describe, expect, it } from 'vitest';
import * as schema from './db/schema';
import {
	createProjectStore,
	parseMoveForm,
	parseOrderForm,
	parseProjectForm,
	parseToolsForm,
	type ProjectStore
} from './project-store';
import { placeHill } from './project-actions';

// drizzle-kit's bundled types pull in drivers we don't install, so describe the two calls we use.
const kit = drizzleKit as unknown as {
	generateSQLiteDrizzleJson(schema: Record<string, unknown>): Promise<unknown>;
	generateSQLiteMigration(prev: unknown, next: unknown): Promise<string[]>;
};

/** An in-memory database with the current schema applied. */
async function freshStore(): Promise<ProjectStore> {
	const client = new Database(':memory:');
	client.pragma('foreign_keys = ON');
	const empty = await kit.generateSQLiteDrizzleJson({});
	const current = await kit.generateSQLiteDrizzleJson(schema);
	for (const sql of await kit.generateSQLiteMigration(empty, current)) client.exec(sql);
	return createProjectStore(drizzle(client, { schema }));
}

function form(entries: [string, string][]): FormData {
	const fd = new FormData();
	for (const [k, v] of entries) fd.append(k, v);
	return fd;
}

describe('project store', () => {
	let store: ProjectStore;
	beforeEach(async () => {
		store = await freshStore();
	});

	it('creates a project with every tool on by default', () => {
		const p = store.createProject({ name: 'Website', description: null });
		const loaded = store.getProject(p.id)!;
		expect(loaded.name).toBe('Website');
		expect(loaded.pinned).toBe(false);
		expect(loaded.tools.every((t) => t.enabled)).toBe(true);
	});

	it('creates a project with only the chosen tools', () => {
		const p = store.createProject({ name: 'Garden', description: null }, ['todos', 'schedule']);
		const enabled = store
			.getProject(p.id)!
			.tools.filter((t) => t.enabled)
			.map((t) => t.key);
		expect(enabled).toEqual(['todos', 'schedule']);
		expect(store.isToolEnabled(p.id, 'chat')).toBe(false);
	});

	it('switches tools on and off', () => {
		const p = store.createProject({ name: 'Move', description: null });
		store.setTools(p.id, ['docs']);
		expect(store.isToolEnabled(p.id, 'docs')).toBe(true);
		expect(store.isToolEnabled(p.id, 'todos')).toBe(false);
		store.setTools(p.id, ['todos', 'docs']);
		expect(store.isToolEnabled(p.id, 'todos')).toBe(true);
	});

	it('keeps a custom tool order, leaving switched-off tools in their slots', () => {
		const p = store.createProject({ name: 'Order', description: null });
		const keys = () => store.getProject(p.id)!.tools.map((t) => t.key);
		expect(keys()).toEqual([
			'todos',
			'messages',
			'chat',
			'docs',
			'schedule',
			'checkins',
			'cards',
			'history'
		]);

		store.setToolOrder(p.id, [
			'cards',
			'todos',
			'messages',
			'chat',
			'docs',
			'schedule',
			'checkins',
			'history'
		]);
		expect(keys()[0]).toBe('cards');

		// Switch chat off; reordering the visible tools must not move it.
		store.setTools(p.id, ['cards', 'todos', 'messages', 'docs', 'schedule', 'checkins', 'history']);
		expect(keys()).toEqual([
			'cards',
			'todos',
			'messages',
			'chat',
			'docs',
			'schedule',
			'checkins',
			'history'
		]);
		store.setToolOrder(p.id, [
			'schedule',
			'cards',
			'todos',
			'messages',
			'docs',
			'checkins',
			'history'
		]);
		expect(keys()).toEqual([
			'schedule',
			'cards',
			'todos',
			'chat',
			'messages',
			'docs',
			'checkins',
			'history'
		]);
		expect(store.isToolEnabled(p.id, 'chat')).toBe(false);

		// Toggling tools keeps the order.
		store.setTools(p.id, ['todos']);
		expect(keys()[0]).toBe('schedule');
	});

	it('moves one switched-on tool a slot at a time', () => {
		const p = store.createProject({ name: 'Nudge', description: null }, [
			'todos',
			'messages',
			'docs'
		]);
		const shown = () =>
			store
				.getProject(p.id)!
				.tools.filter((t) => t.enabled)
				.map((t) => t.key);

		store.moveTool(p.id, 'docs', -1);
		expect(shown()).toEqual(['todos', 'docs', 'messages']);
		store.moveTool(p.id, 'todos', 1);
		expect(shown()).toEqual(['docs', 'todos', 'messages']);
		// Past either end, or for a missing project, nothing changes.
		store.moveTool(p.id, 'docs', -1);
		store.moveTool('missing', 'docs', 1);
		expect(shown()).toEqual(['docs', 'todos', 'messages']);
	});

	it('lists pinned projects first, by name', () => {
		const a = store.createProject({ name: 'Zeta', description: null });
		store.createProject({ name: 'Middle', description: null });
		const c = store.createProject({ name: 'Alpha', description: null });
		store.setPinned(a.id, true);
		store.setPinned(c.id, true);
		expect(store.listProjects().map((p) => p.name)).toEqual(['Alpha', 'Zeta', 'Middle']);
	});

	it('updates and deletes a project', () => {
		const p = store.createProject({ name: 'Old', description: null });
		expect(store.updateProject(p.id, { name: 'New', description: 'Fresh' })).toBe(true);
		expect(store.getProject(p.id)!.description).toBe('Fresh');
		expect(store.deleteProject(p.id)).toBe(true);
		expect(store.getProject(p.id)).toBeUndefined();
		expect(store.updateProject(p.id, { name: 'x', description: null })).toBe(false);
	});

	it('puts the hill chart on top by default, and moves or hides it', () => {
		const p = store.createProject({ name: 'Hilly', description: null });
		expect(store.getProject(p.id)!.hillPlacement).toBe('top');
		expect(store.setHillPlacement(p.id, 'bottom')).toBe(true);
		expect(store.getProject(p.id)!.hillPlacement).toBe('bottom');
		store.setHillPlacement(p.id, 'hidden');
		expect(store.getProject(p.id)!.hillPlacement).toBe('hidden');
		expect(store.setHillPlacement('missing', 'top')).toBe(false);
	});

	it('saves the hill placement from the arrange form', () => {
		const p = store.createProject({ name: 'Hilly', description: null });
		expect(placeHill(store, p.id, form([['placement', 'hidden']]))).toEqual({
			placeHill: { placement: 'hidden' }
		});
		expect(store.getProject(p.id)!.hillPlacement).toBe('hidden');
		expect(placeHill(store, p.id, form([['placement', 'left']]))).toMatchObject({ status: 400 });
		expect(() => placeHill(store, 'missing', form([['placement', 'top']]))).toThrow();
	});

	it('saves and clears project dates', () => {
		const p = store.createProject({
			name: 'Trip',
			description: null,
			startsOn: '2026-12-01',
			endsOn: '2026-12-20'
		});
		expect(store.getProject(p.id)).toMatchObject({ startsOn: '2026-12-01', endsOn: '2026-12-20' });
		store.updateProject(p.id, { name: 'Trip', description: null, startsOn: null, endsOn: null });
		expect(store.getProject(p.id)).toMatchObject({ startsOn: null, endsOn: null });
	});
});

describe('form parsing', () => {
	it('requires a name and trims fields', () => {
		const blank = parseProjectForm(form([['name', '  ']]));
		expect(blank.ok).toBe(false);
		expect(!blank.ok && blank.errors.name).toBeTruthy();
		expect(
			parseProjectForm(
				form([
					['name', ' Trip '],
					['description', ' ']
				])
			)
		).toEqual({
			ok: true,
			data: { name: 'Trip', description: null, startsOn: null, endsOn: null }
		});
	});

	it('checks the start and end dates', () => {
		const parse = (startsOn: string, endsOn: string) =>
			parseProjectForm(
				form([
					['name', 'Trip'],
					['startsOn', startsOn],
					['endsOn', endsOn]
				])
			);
		expect(parse('2026-12-01', '2027-01-15')).toMatchObject({
			ok: true,
			data: { startsOn: '2026-12-01', endsOn: '2027-01-15' }
		});
		expect(parse('2026-12-01', '')).toMatchObject({ ok: true, data: { endsOn: null } });
		const errorsOf = (startsOn: string, endsOn: string) => {
			const result = parse(startsOn, endsOn);
			return result.ok ? [] : Object.keys(result.errors);
		};
		expect(errorsOf('2026-02-30', '')).toEqual(['startsOn']);
		expect(errorsOf('', '2026-12-01')).toEqual(['endsOn']);
		expect(errorsOf('2026-12-10', '2026-12-01')).toEqual(['endsOn']);
	});

	it('keeps only known tool keys, in catalog order', () => {
		const fd = form([
			['tools', 'schedule'],
			['tools', 'bogus'],
			['tools', 'todos']
		]);
		expect(parseToolsForm(fd)).toEqual(['todos', 'schedule']);
	});
});

describe('reorder forms', () => {
	it('reads the dragged order', () => {
		expect(
			parseOrderForm(
				form([
					['order', 'cards'],
					['order', 'todos']
				])
			)
		).toEqual(['cards', 'todos']);
		expect(parseOrderForm(form([]))).toEqual([]);
	});

	it('reads a move button', () => {
		expect(parseMoveForm(form([['move', 'docs:earlier']]))).toEqual({ key: 'docs', by: -1 });
		expect(parseMoveForm(form([['move', 'docs:later']]))).toEqual({ key: 'docs', by: 1 });
		expect(parseMoveForm(form([['move', 'docs:sideways']]))).toBeNull();
		expect(parseMoveForm(form([['move', ':later']]))).toBeNull();
		expect(parseMoveForm(form([]))).toBeNull();
	});
});
