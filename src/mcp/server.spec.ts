import { describe, expect, it } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { createTestDb } from '#lib/server/db/test-db.ts';
import { createProjectStore } from '#lib/server/project-store.ts';
import { createList, createTodo } from '#lib/server/todos.ts';
import { createQuestion } from '#lib/server/checkins.ts';
import { createCategory } from '#lib/server/messages.ts';
import { createTrailheadServer } from './server.ts';

const TODAY = '2026-12-14'; // a Monday

async function setup() {
	const db = await createTestDb();
	const store = createProjectStore(db);
	const app = store.createProject({ name: 'Trailhead', description: 'The project manager' });
	const other = store.createProject({ name: 'Website', description: null }, ['todos']);
	const server = createTrailheadServer({ db, uploadsDir: '/nonexistent', today: () => TODAY });
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: 'test', version: '1.0.0' });
	await client.connect(clientSide);

	async function call(name: string, args: Record<string, unknown> = {}) {
		const result = await client.callTool({ name, arguments: args });
		const text = (result.content as { type: string; text: string }[])[0].text;
		return { isError: result.isError === true, text, json: () => JSON.parse(text) as unknown };
	}
	return { db, app, other, call, client };
}

describe('Trailhead MCP server', () => {
	it('lists its tools', async () => {
		const { client } = await setup();
		const { tools } = await client.listTools();
		const names = tools.map((t) => t.name);
		expect(names).toContain('get_project_overview');
		expect(names).toContain('move_card');
		expect(names.some((n) => n.startsWith('delete'))).toBe(false);
	});

	it('lists projects with their switched-on tools', async () => {
		const { call } = await setup();
		const projects = (await call('list_projects')).json() as { name: string; tools: string[] }[];
		expect(projects.map((p) => p.name).sort()).toEqual(['Trailhead', 'Website']);
		expect(projects.find((p) => p.name === 'Website')!.tools).toEqual(['todos']);
	});

	it('finds projects, lists and columns by name', async () => {
		const { call, app } = await setup();
		await call('create_todo_list', { project: 'trail', name: 'MCP server' });
		const todo = (
			await call('add_todo', {
				project: 'Trailhead',
				list: 'mcp server',
				title: 'Write AGENTS.md',
				dueOn: '2026-12-20'
			})
		).json() as { id: string; completed: boolean };
		expect(todo.completed).toBe(false);

		const done = (await call('complete_todo', { project: app.id, todoId: todo.id })).json() as {
			completed: boolean;
		};
		expect(done.completed).toBe(true);
	});

	it('explains what went wrong instead of failing', async () => {
		const { call } = await setup();
		const missing = await call('get_project_overview', { project: 'Nope' });
		expect(missing.isError).toBe(true);
		expect(missing.text).toContain('Options: "');

		const off = await call('get_card_table', { project: 'Website' });
		expect(off.isError).toBe(true);
		expect(off.text).toContain('switched off');

		await call('create_todo_list', { project: 'Trailhead', name: 'Bugs' });
		const bad = await call('add_todo', {
			project: 'Trailhead',
			list: 'Bugs',
			title: 'x',
			dueOn: '2026-02-30'
		});
		expect(bad.isError).toBe(true);
		expect(bad.text).toContain('dueOn');
	});

	it('updates only the fields given and clears with null', async () => {
		const { call, db, app } = await setup();
		const list = createList(db, app.id, { name: 'L', description: null });
		const t = createTodo(db, app.id, list.id, { title: 'A', notes: 'n', dueOn: '2026-12-15' })!;
		const updated = (
			await call('update_todo', {
				project: 'Trailhead',
				todoId: t.id,
				title: 'B',
				dueOn: null
			})
		).json() as { title: string; notes: string; dueOn: string | null };
		expect(updated).toMatchObject({ title: 'B', notes: 'n', dueOn: null });
	});

	it('works the card table: add to triage, then move to Done', async () => {
		const { call } = await setup();
		const card = (await call('add_card', { project: 'Trailhead', title: 'Fix login' })).json() as {
			id: string;
			column: string;
		};
		expect(card.column).toBe('Triage');
		const moved = (
			await call('move_card', {
				project: 'Trailhead',
				cardId: card.id,
				column: 'done'
			})
		).json() as { column: string };
		expect(moved.column).toBe('Done');
	});

	it('posts messages in a named category and comments on them', async () => {
		const { call, db, app } = await setup();
		createCategory(db, app.id, 'FYI');
		const posted = (
			await call('post_message', {
				project: 'Trailhead',
				title: 'Shipped the MCP server',
				body: 'Agents can now **read** projects.',
				category: 'fyi'
			})
		).json() as { id: string; categoryId: string };
		expect(posted.categoryId).toBeTruthy();
		await call('comment_on_message', {
			project: 'Trailhead',
			messageId: posted.id,
			body: 'Nice'
		});
		const read = (
			await call('read_message', {
				project: 'Trailhead',
				messageId: posted.id
			})
		).json() as { category: string; comments: { body: string }[] };
		expect(read.category).toBe('FYI');
		expect(read.comments.map((c) => c.body)).toEqual(['Nice']);
	});

	it('creates and rewrites docs', async () => {
		const { call } = await setup();
		const doc = (
			await call('create_doc', {
				project: 'Trailhead',
				title: 'Architecture',
				body: '# v1'
			})
		).json() as { id: string };
		await call('update_doc', { project: 'Trailhead', itemId: doc.id, body: '# v2' });
		const read = (await call('read_doc', { project: 'Trailhead', itemId: doc.id })).json() as {
			title: string;
			body: string;
		};
		expect(read).toMatchObject({ title: 'Architecture', body: '# v2' });
	});

	it('adds schedule entries and reads them back with project dates', async () => {
		const { call } = await setup();
		const entry = await call('add_schedule_entry', {
			project: 'Trailhead',
			kind: 'milestone',
			title: 'v1.0',
			startsOn: '2026-12-31'
		});
		expect(entry.isError).toBe(false);
		const schedule = (await call('get_schedule', { project: 'Trailhead' })).json() as {
			entries: { title: string }[];
		};
		expect(schedule.entries.map((e) => e.title)).toEqual(['v1.0']);
	});

	it('answers the check-in that is waiting', async () => {
		const { call, db, app } = await setup();
		const q = createQuestion(
			db,
			app.id,
			{ prompt: 'What did you work on?', cadence: 'daily', weekday: 1 },
			TODAY
		);
		const answer = (
			await call('answer_checkin', {
				project: 'Trailhead',
				questionId: q.id,
				body: 'Built the MCP server.'
			})
		).json() as { askedOn: string };
		expect(answer.askedOn).toBe(TODAY);
		const agenda = (await call('get_agenda')).json() as { checkins: unknown[] };
		expect(agenda.checkins).toEqual([]);
	});

	it('moves lists on the hill chart', async () => {
		const { call, db, app } = await setup();
		createList(db, app.id, { name: 'Search', description: null });
		const placed = (
			await call('move_on_hill', {
				project: 'Trailhead',
				list: 'Search',
				position: 70
			})
		).json() as { position: number; phase: string };
		expect(placed).toEqual({ list: 'Search', position: 70, phase: 'Making it happen' });
	});

	it('gives an overview with ids for every switched-on tool', async () => {
		const { call, db, app } = await setup();
		const list = createList(db, app.id, { name: 'Launch', description: null });
		const t = createTodo(db, app.id, list.id, { title: 'Write docs', notes: null, dueOn: null })!;
		await call('add_card', { project: 'Trailhead', title: 'Dark mode' });
		const { text } = await call('get_project_overview', { project: 'Trailhead' });
		expect(text).toContain('# Trailhead');
		expect(text).toContain(`- [ ] Write docs \`${t.id}\``);
		expect(text).toContain('## Card Table');
		expect(text).toContain('Dark mode');
		expect(text).toContain('## Check-ins');

		const website = (await call('get_project_overview', { project: 'Website' })).text;
		expect(website).not.toContain('## Card Table');
	});
});
