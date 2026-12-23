import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { TOOL_KEYS } from '#lib/tools.ts';
import { createTestDb } from '#lib/server/db/test-db.ts';
import { createProjectStore } from '#lib/server/project-store.ts';
import { createList, createTodo } from '#lib/server/todos.ts';
import { createQuestion, setPaused } from '#lib/server/checkins.ts';
import { createFile, createFolder, createLink } from '#lib/server/docs.ts';
import { createCategory } from '#lib/server/messages.ts';
import { linkRepo, syncHistory } from '#lib/server/history.ts';
import type { GitHubClient } from '#lib/server/github.ts';
import { createTrailheadServer } from './server.ts';

const TODAY = '2026-12-14'; // a Monday

async function setup(uploadsDir = '/nonexistent') {
	const db = await createTestDb();
	const store = createProjectStore(db);
	const app = store.createProject({ name: 'Trailhead', description: 'The project manager' });
	const other = store.createProject({ name: 'Website', description: null }, ['todos']);
	const server = createTrailheadServer({ db, uploadsDir, today: () => TODAY });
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
		expect(names).toContain('add_column');
		expect(names).toContain('update_column');
		expect(names).toContain('get_card');
		expect(names).toContain('comment_on_card');
		expect(names.some((n) => n.startsWith('delete'))).toBe(false);
	});

	it('lists projects with their switched-on tools', async () => {
		const { call } = await setup();
		const projects = (await call('list_projects')).json() as { name: string; tools: string[] }[];
		expect(projects.map((p) => p.name).sort()).toEqual(['Trailhead', 'Website']);
		expect(projects.find((p) => p.name === 'Website')!.tools).toEqual(['todos']);
	});

	it('creates a project with every tool on, ready for the other tools', async () => {
		const { call } = await setup();
		const created = (
			await call('create_project', {
				name: '  Mobile app ',
				description: 'The phone client',
				startsOn: '2026-12-14',
				endsOn: '2027-01-31'
			})
		).json() as { id: string };
		expect(created).toMatchObject({
			name: 'Mobile app',
			description: 'The phone client',
			startsOn: '2026-12-14',
			endsOn: '2027-01-31',
			tools: TOOL_KEYS
		});
		expect((await call('list_projects')).json()).toContainEqual(created);

		const card = await call('add_card', { project: 'mobile', title: 'First ticket' });
		expect(card.isError).toBe(false);
	});

	it('creates a project from just a name', async () => {
		const { call } = await setup();
		expect((await call('create_project', { name: 'Ideas' })).json()).toMatchObject({
			name: 'Ideas',
			description: null,
			startsOn: null,
			endsOn: null
		});
	});

	it('checks a new project like the app form does, and saves nothing when it is wrong', async () => {
		const { call } = await setup();
		const wrong: [Record<string, string>, string][] = [
			[{ name: '  ' }, 'Give the project a name.'],
			[{ name: 'x'.repeat(101) }, 'Keep the name under'],
			[{ name: 'Ideas', startsOn: '2026-02-30' }, 'startsOn'],
			[{ name: 'Ideas', endsOn: '2026-12-20' }, 'Add a start date too.'],
			[{ name: 'Ideas', startsOn: '2026-12-20', endsOn: '2026-12-19' }, 'endsOn']
		];
		for (const [args, problem] of wrong) {
			const result = await call('create_project', args);
			expect(result.isError).toBe(true);
			expect(result.text).toContain(problem);
		}
		expect((await call('list_projects')).json()).toHaveLength(2);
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

describe('Trailhead MCP server, reading in detail', () => {
	it('lists to-dos with or without completed ones, and refuses unknown to-dos', async () => {
		const { call, db, app } = await setup();
		const list = createList(db, app.id, { name: 'Launch', description: 'Ship it' });
		const a = createTodo(db, app.id, list.id, { title: 'A', notes: null, dueOn: null })!;
		createTodo(db, app.id, list.id, { title: 'B', notes: null, dueOn: null });
		await call('complete_todo', { project: 'Trailhead', todoId: a.id });

		const open = (await call('list_todos', { project: 'Trailhead' })).json() as {
			open: { title: string }[];
			completedCount: number;
		}[];
		expect(open[0].open.map((t) => t.title)).toEqual(['B']);
		expect(open[0].completedCount).toBe(1);

		const all = (
			await call('list_todos', {
				project: 'Trailhead',
				list: 'launch',
				includeCompleted: true
			})
		).json() as { completed: { title: string }[] }[];
		expect(all[0].completed.map((t) => t.title)).toEqual(['A']);

		for (const [tool, args] of [
			['complete_todo', { todoId: 'nope' }],
			['update_todo', { todoId: 'nope', title: 'x' }],
			['update_card', { cardId: 'nope', title: 'x' }],
			['move_card', { cardId: 'nope', column: 'done' }],
			['get_card', { cardId: 'nope' }],
			['comment_on_card', { cardId: 'nope', body: 'hi' }],
			['read_message', { messageId: 'nope' }],
			['comment_on_message', { messageId: 'nope', body: 'hi' }],
			['read_doc', { itemId: 'nope' }],
			['update_doc', { itemId: 'nope', body: 'x' }],
			['list_docs', { folderId: 'nope' }],
			['create_doc', { title: 'x', body: '', folderId: 'nope' }],
			['answer_checkin', { questionId: 'nope', body: 'x' }]
		] as const) {
			const result = await call(tool, { project: 'Trailhead', ...args });
			expect(result.isError, tool).toBe(true);
			expect(result.text, tool).toMatch(/^No /);
		}
	});

	it('says when a name matches more than one thing', async () => {
		const { call, db, app } = await setup();
		createList(db, app.id, { name: 'Bugs: web', description: null });
		createList(db, app.id, { name: 'Bugs: api', description: null });
		const result = await call('add_todo', { project: 'Trailhead', list: 'bugs', title: 'x' });
		expect(result.isError).toBe(true);
		expect(result.text).toContain('matches more than one');
	});

	it('shows the card table and updates cards', async () => {
		const { call } = await setup();
		const card = (
			await call('add_card', {
				project: 'Trailhead',
				title: 'Search',
				column: 'not now'
			})
		).json() as { id: string; column: string };
		expect(card.column).toBe('Not now');
		const updated = (
			await call('update_card', {
				project: 'Trailhead',
				cardId: card.id,
				notes: 'Later',
				dueOn: '2027-01-10'
			})
		).json() as { title: string; notes: string; dueOn: string };
		expect(updated).toMatchObject({ title: 'Search', notes: 'Later', dueOn: '2027-01-10' });

		const board = (await call('get_card_table', { project: 'Trailhead' })).json() as {
			kind: string;
			cards: { title: string }[];
		}[];
		expect(board.map((c) => c.kind)).toEqual(['triage', 'done', 'not_now']);
		expect(board[2].cards.map((c) => c.title)).toEqual(['Search']);
	});

	it('tracks cards as issues: labels, links, comments and get_card', async () => {
		const { call } = await setup();
		type Detail = {
			id: string;
			column: string;
			labels: string[];
			parent: { storyId: string } | null;
			children: { storyId: string }[];
			blockedBy: { storyId: string; open: boolean }[];
			blocking: { storyId: string }[];
			blocked: boolean;
			comments?: { body: string }[];
		};
		await call('add_card', { project: 'Trailhead', title: 'Export spec', storyId: 'S-01' });
		await call('add_card', { project: 'Trailhead', title: 'Schema', storyId: 'T-01' });
		const ticket = (
			await call('add_card', {
				project: 'Trailhead',
				title: 'Export to CSV',
				storyId: 'T-02',
				labels: ['Ready-for-agent', 'enhancement'],
				parent: 'S-01',
				blockedBy: ['T-01']
			})
		).json() as Detail;
		expect(ticket).toMatchObject({
			column: 'Triage',
			labels: ['enhancement', 'ready-for-agent'],
			parent: { storyId: 'S-01' },
			blockedBy: [{ storyId: 'T-01', open: true }],
			blocked: true
		});
		expect(ticket.comments).toBeUndefined();

		const comment = await call('comment_on_card', {
			project: 'Trailhead',
			cardId: 'T-02',
			body: 'Started. — Claude Code'
		});
		expect(comment.isError).toBe(false);
		expect(
			(await call('comment_on_card', { project: 'Trailhead', cardId: 'T-02', body: ' ' })).isError
		).toBe(true);

		const board = (
			await call('get_card_table', { project: 'Trailhead', label: 'READY-FOR-AGENT' })
		).json() as {
			cards: {
				storyId: string;
				labels: string[];
				blockedBy: string[];
				blocked: boolean;
				parentId: string;
			}[];
		}[];
		const cards = board.flatMap((c) => c.cards);
		expect(cards.map((c) => c.storyId)).toEqual(['T-02']);
		expect(cards[0]).toMatchObject({ blocked: true, blockedBy: [expect.any(String)] });
		expect(board).toHaveLength(3);

		await call('move_card', { project: 'Trailhead', cardId: 'T-01', column: 'done' });
		const read = (
			await call('get_card', { project: 'Trailhead', cardId: 't-02' })
		).json() as Detail;
		expect(read.blocked).toBe(false);
		expect(read.blockedBy).toMatchObject([
			{ storyId: 'T-01', title: 'Schema', column: 'Done', open: false }
		]);
		expect(read.comments!.map((c) => c.body)).toEqual(['Started. — Claude Code']);
		const spec = (
			await call('get_card', { project: 'Trailhead', cardId: 'S-01' })
		).json() as Detail;
		expect(spec.children.map((c) => c.storyId)).toEqual(['T-02']);
		const schema = (
			await call('get_card', { project: 'Trailhead', cardId: 'T-01' })
		).json() as Detail;
		expect(schema.blocking.map((c) => c.storyId)).toEqual(['T-02']);

		const cleared = (
			await call('update_card', {
				project: 'Trailhead',
				cardId: 'T-02',
				labels: [],
				parent: null,
				blockedBy: []
			})
		).json() as Detail;
		expect(cleared).toMatchObject({ labels: [], parent: null, blockedBy: [], blocked: false });
		// Leaving links out keeps them.
		await call('update_card', { project: 'Trailhead', cardId: 'T-02', parent: 'S-01' });
		const kept = (
			await call('update_card', { project: 'Trailhead', cardId: 'T-02', title: 'Export to CSV' })
		).json() as Detail;
		expect(kept.parent).toMatchObject({ storyId: 'S-01' });
	});

	it('refuses links that loop or labels with commas, and changes nothing then', async () => {
		const { call } = await setup();
		await call('add_card', { project: 'Trailhead', title: 'A', storyId: 'T-01' });
		await call('add_card', {
			project: 'Trailhead',
			title: 'B',
			storyId: 'T-02',
			blockedBy: ['T-01']
		});

		const loop = await call('update_card', {
			project: 'Trailhead',
			cardId: 'T-01',
			title: 'Renamed',
			blockedBy: ['T-02']
		});
		expect(loop.isError).toBe(true);
		expect(loop.text).toBe('"T-02 · B" is already blocked by "T-01 · A", so it can\'t block it.');
		const self = await call('update_card', {
			project: 'Trailhead',
			cardId: 'T-01',
			parent: 'T-01'
		});
		expect(self.text).toMatch(/own parent/);
		const commas = await call('add_card', { project: 'Trailhead', title: 'C', labels: ['a,b'] });
		expect(commas.isError).toBe(true);
		const missing = await call('add_card', { project: 'Trailhead', title: 'D', parent: 'T-99' });
		expect(missing.isError).toBe(true);

		const board = (await call('get_card_table', { project: 'Trailhead' })).json() as {
			cards: { title: string }[];
		}[];
		expect(board[0].cards.map((c) => c.title)).toEqual(['A', 'B']);
	});

	it('builds a story map: activity columns and user story cards', async () => {
		const { call } = await setup();
		type Col = { name: string; kind: string };
		await call('add_column', { project: 'Trailhead', name: 'Jugar' });
		await call('add_column', { project: 'Trailhead', name: 'Finalizar' });
		await call('add_column', { project: 'Trailhead', name: 'Ingresar', position: 0 });
		const cols = (
			await call('add_column', { project: 'Trailhead', name: 'Configurar', position: 1 })
		).json() as Col[];
		expect(cols.map((c) => c.name)).toEqual([
			'Triage',
			'Ingresar',
			'Configurar',
			'Jugar',
			'Finalizar',
			'Done',
			'Not now'
		]);

		const moved = (
			await call('update_column', {
				project: 'Trailhead',
				column: 'finalizar',
				position: 0,
				name: 'Terminar'
			})
		).json() as Col[];
		expect(moved.map((c) => c.name).slice(1, 5)).toEqual([
			'Terminar',
			'Ingresar',
			'Configurar',
			'Jugar'
		]);
		const renamed = (
			await call('update_column', { project: 'Trailhead', column: 'triage', name: 'Ideas' })
		).json() as Col[];
		expect(renamed[0]).toMatchObject({ name: 'Ideas', kind: 'triage' });
		const builtIn = await call('update_column', {
			project: 'Trailhead',
			column: 'done',
			position: 0
		});
		expect(builtIn.isError).toBe(true);
		expect(builtIn.text).toContain('keeps its place');
		const badName = await call('add_column', { project: 'Trailhead', name: ' ' });
		expect(badName.isError).toBe(true);

		const story = (
			await call('add_card', {
				project: 'Trailhead',
				column: 'Jugar',
				storyId: 'HU-01',
				title: 'Iniciar partida',
				notes: 'Como jugador, quiero iniciar una partida, para jugar al ahorcado.',
				acceptanceCriteria: ['AC-1: se ve un guion bajo por cada letra', 'se ven 6 vidas'],
				status: 'Hecho',
				sideNote: 'Ver Notes.md'
			})
		).json() as Record<string, unknown>;
		expect(story).toMatchObject({
			storyId: 'HU-01',
			column: 'Jugar',
			acceptanceCriteria: ['se ve un guion bajo por cada letra', 'se ven 6 vidas'],
			status: 'Hecho',
			sideNote: 'Ver Notes.md'
		});

		const updated = (
			await call('update_card', {
				project: 'Trailhead',
				cardId: 'hu-01',
				acceptanceCriteria: ['se ven 6 vidas'],
				status: null
			})
		).json() as Record<string, unknown>;
		expect(updated).toMatchObject({
			title: 'Iniciar partida',
			acceptanceCriteria: ['se ven 6 vidas'],
			status: null,
			sideNote: 'Ver Notes.md'
		});
		const cleared = (
			await call('update_card', { project: 'Trailhead', cardId: 'HU-01', acceptanceCriteria: null })
		).json() as Record<string, unknown>;
		expect(cleared.acceptanceCriteria).toEqual([]);

		const after = (
			await call('move_card', { project: 'Trailhead', cardId: 'HU-01', column: 'Terminar' })
		).json() as { column: string };
		expect(after.column).toBe('Terminar');

		await call('update_card', {
			project: 'Trailhead',
			cardId: 'HU-01',
			acceptanceCriteria: ['a', 'b'],
			status: 'WIP'
		});
		const overview = (await call('get_project_overview', { project: 'Trailhead' })).text;
		expect(overview).toContain('- HU-01 · Iniciar partida — WIP (2 AC)');
		const board = (await call('get_card_table', { project: 'Trailhead' })).json() as {
			name: string;
			cards: { storyId: string }[];
		}[];
		expect(board.find((c) => c.name === 'Terminar')!.cards[0].storyId).toBe('HU-01');
	});

	it('lists messages, filtered by category', async () => {
		const { call, db, app } = await setup();
		createCategory(db, app.id, 'Pitch');
		await call('post_message', {
			project: 'Trailhead',
			title: 'Idea',
			body: '',
			category: 'Pitch'
		});
		await call('post_message', { project: 'Trailhead', title: 'Note', body: '' });
		const all = (await call('list_messages', { project: 'Trailhead' })).json() as {
			categories: { name: string }[];
			messages: { title: string }[];
		};
		expect(all.categories.map((c) => c.name)).toEqual(['Pitch']);
		expect(all.messages).toHaveLength(2);
		const pitches = (
			await call('list_messages', {
				project: 'Trailhead',
				category: 'pitch'
			})
		).json() as { messages: { title: string; category: string }[] };
		expect(pitches.messages).toEqual([
			expect.objectContaining({ title: 'Idea', category: 'Pitch' })
		]);
	});

	it('lists docs by folder and reads links and uploaded files', async () => {
		const uploads = mkdtempSync(path.join(os.tmpdir(), 'trailhead-uploads-'));
		const { call, db, app } = await setup(uploads);
		const folder = createFolder(db, app.id, null, 'Specs');
		await call('create_doc', {
			project: 'Trailhead',
			title: 'API',
			body: '# API',
			folderId: folder.id
		});
		const link = createLink(db, app.id, null, {
			title: 'Figma',
			url: 'https://figma.com/x',
			body: ''
		});
		const file = (id: string, fileName: string, mimeType: string, size: number) =>
			createFile(db, app.id, null, { id, title: fileName, fileName, mimeType, size });
		const text = file(crypto.randomUUID(), 'notes.md', 'text/markdown', 5);
		mkdirSync(path.join(uploads, app.id), { recursive: true });
		writeFileSync(path.join(uploads, app.id, text.id), '# Hi\n');
		const missing = file(crypto.randomUUID(), 'gone.json', 'application/json', 5);
		const big = file(crypto.randomUUID(), 'dump.log', 'text/plain', 10_000_000);
		const image = file(crypto.randomUUID(), 'logo.png', 'image/png', 100);

		const top = (await call('list_docs', { project: 'Trailhead' })).json() as {
			folders: { path: string }[];
			items: { title: string }[];
		};
		expect(top.folders.map((f) => f.path)).toEqual(['Specs']);
		expect(top.items.map((i) => i.title).sort()).toEqual(
			['Figma', 'dump.log', 'gone.json', 'logo.png', 'notes.md'].sort()
		);
		const inFolder = (
			await call('list_docs', {
				project: 'Trailhead',
				folderId: folder.id
			})
		).json() as { items: { title: string }[] };
		expect(inFolder.items.map((i) => i.title)).toEqual(['API']);

		const read = async (itemId: string) =>
			(await call('read_doc', { project: 'Trailhead', itemId })).json() as {
				url?: string;
				contents?: string | null;
				note?: string;
			};
		expect((await read(link.id)).url).toBe('https://figma.com/x');
		expect(await read(text.id)).toMatchObject({ contents: '# Hi\n' });
		expect((await read(missing.id)).note).toContain('missing');
		expect((await read(big.id)).note).toContain('too large');
		expect((await read(image.id)).note).toContain('Binary');

		const notDoc = await call('update_doc', { project: 'Trailhead', itemId: link.id, title: 'x' });
		expect(notDoc.isError).toBe(true);
	});

	it('checks schedule ranges', async () => {
		const { call } = await setup();
		const bad = await call('get_schedule', {
			project: 'Trailhead',
			from: '2026-12-20',
			to: '2026-12-01'
		});
		expect(bad.isError).toBe(true);
		const ok = (
			await call('get_schedule', {
				project: 'Trailhead',
				from: '2026-12-01',
				to: '2026-12-31'
			})
		).json() as { from: string; to: string };
		expect(ok).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
	});

	it('lists check-ins and refuses days they were not asked', async () => {
		const { call, db, app } = await setup();
		const q = createQuestion(
			db,
			app.id,
			{ prompt: 'Weekly wins?', cadence: 'weekly', weekday: 5 },
			TODAY
		);
		const notYet = await call('answer_checkin', {
			project: 'Trailhead',
			questionId: q.id,
			body: 'x'
		});
		expect(notYet.isError).toBe(true);
		const wrongDay = await call('answer_checkin', {
			project: 'Trailhead',
			questionId: q.id,
			body: 'x',
			askedOn: TODAY
		});
		expect(wrongDay.text).toContain('not asked on');

		const listed = (await call('list_checkins', { project: 'Trailhead' })).json() as {
			questions: { prompt: string; schedule: string; nextOn: string }[];
		};
		expect(listed.questions).toEqual([
			expect.objectContaining({
				prompt: 'Weekly wins?',
				schedule: 'Every Friday',
				nextOn: '2026-12-18'
			})
		]);
	});

	it('puts everything in the overview', async () => {
		const { call, db, app } = await setup();
		createProjectStore(db).updateProject(app.id, {
			name: 'Trailhead',
			description: 'The project manager',
			startsOn: '2026-12-01',
			endsOn: null
		});
		const list = createList(db, app.id, { name: 'Search', description: 'Find things fast' });
		await call('move_on_hill', { project: 'Trailhead', list: 'Search', position: 30 });
		createList(db, app.id, { name: 'Empty', description: null });
		createTodo(db, app.id, list.id, { title: 'Index docs', notes: null, dueOn: '2026-12-20' });
		for (let i = 1; i <= 7; i++) {
			const c = (await call('add_card', { project: 'Trailhead', title: `Card ${i}` })).json() as {
				id: string;
			};
			await call('move_card', { project: 'Trailhead', cardId: c.id, column: 'done', position: 0 });
		}
		await call('add_schedule_entry', {
			project: 'Trailhead',
			title: 'Demo',
			startsOn: '2026-12-16',
			startTime: '10:00',
			endTime: '11:00'
		});
		await call('add_schedule_entry', {
			project: 'Trailhead',
			title: 'Sprint',
			startsOn: '2026-12-15',
			endsOn: '2026-12-19'
		});
		createCategory(db, app.id, 'FYI');
		const m = (
			await call('post_message', {
				project: 'Trailhead',
				title: 'Kickoff',
				body: 'Hi',
				category: 'FYI'
			})
		).json() as { id: string };
		await call('comment_on_message', { project: 'Trailhead', messageId: m.id, body: 'Yes' });
		const folder = createFolder(db, app.id, null, 'Specs');
		await call('create_doc', {
			project: 'Trailhead',
			title: 'Plan',
			body: '',
			folderId: folder.id
		});
		const q = createQuestion(
			db,
			app.id,
			{ prompt: 'Blockers?', cadence: 'daily', weekday: 1 },
			TODAY
		);
		setPaused(db, app.id, q.id, true, TODAY);
		createQuestion(db, app.id, { prompt: 'Today?', cadence: 'daily', weekday: 1 }, TODAY);

		const { text } = await call('get_project_overview', { project: 'Trailhead' });
		expect(text).toContain('The project manager');
		expect(text).toContain('Runs 2026-12-01 → ongoing.');
		expect(text).toContain('hill 30/100, figuring it out');
		expect(text).toContain('Find things fast');
		expect(text).toContain('_Nothing open._');
		expect(text).toContain('Index docs (due 2026-12-20)');
		expect(text).toContain('…and 2 more');
		expect(text).toContain('2026-12-16 10:00–11:00 · event: Demo');
		expect(text).toContain('2026-12-15 → 2026-12-19 · event: Sprint');
		expect(text).toContain('to-do due: Index docs (Search)');
		expect(text).toContain('[FYI] Kickoff');
		expect(text).toContain('1 comments');
		expect(text).toContain('doc: Specs / Plan');
		expect(text).toContain('"Blockers?" · Every day · paused');
		expect(text).toContain(`"Today?" · Every day · waiting for an answer for ${TODAY}`);
	});

	it('shows empty sections plainly', async () => {
		const { call } = await setup();
		const { text } = await call('get_project_overview', { project: 'Trailhead' });
		for (const empty of [
			'_No lists yet._',
			'_Nothing coming up._',
			'_No messages yet._',
			'_Empty._',
			'_No questions yet._',
			'_No repository linked._',
			'No dates set.'
		])
			expect(text).toContain(empty);
	});
});

describe('Trailhead MCP server, version history', () => {
	const github: GitHubClient = {
		defaultBranch: () => Promise.resolve('main'),
		mergedPulls: () =>
			Promise.resolve([
				{
					number: 7,
					title: 'feat(cards)!: new board',
					body: 'Cards move by drag and drop.',
					author: 'dev',
					url: 'https://github.com/a/b/pull/7',
					mergedAt: '2026-12-14T10:00:00Z',
					mergeSha: null
				}
			]),
		commits: () =>
			Promise.resolve([
				{
					sha: 'abcdef123',
					parents: [],
					message: 'fix: typo',
					author: 'dev',
					url: 'https://github.com/a/b/commit/abcdef123',
					committedAt: '2026-12-13T10:00:00Z'
				}
			]),
		releases: () => Promise.resolve([])
	};

	it('explains when no repository is linked or the tool is off', async () => {
		const { call } = await setup();
		const none = await call('get_version_history', { project: 'Trailhead' });
		expect(none.isError).toBe(true);
		expect(none.text).toMatch(/doesn't follow a GitHub repository/);
		expect((await call('get_version_history', { project: 'Website' })).isError).toBe(true);
	});

	it('reads the synced history and puts it in the overview', async () => {
		const { call, db, app } = await setup();
		linkRepo(db, app.id, 'a/b');
		await syncHistory(db, app.id, github, new Date('2026-12-14T11:00:00Z'));

		const history = (await call('get_version_history', { project: 'Trailhead' })).json();
		expect(history).toMatchObject({
			repo: 'a/b',
			branch: 'main',
			syncError: null,
			periods: [
				{
					title: 'This week',
					summary: '1 new thing and 1 fix',
					sections: [
						{
							kind: 'New',
							changes: [
								{
									title: 'New board',
									area: 'Cards',
									breaking: true,
									details: 'Cards move by drag and drop.',
									ref: '#7'
								}
							]
						},
						{ kind: 'Fixed', changes: [{ title: 'Typo', ref: 'abcdef1' }] }
					]
				}
			]
		});

		const { text } = await call('get_project_overview', { project: 'Trailhead' });
		expect(text).toContain('From a/b (synced 2026-12-14T11:00:00.000Z)');
		expect(text).toContain('- This week: 1 new thing and 1 fix');
		expect(text).toContain('  - New: New board');

		linkRepo(db, app.id, 'c/d');
		expect((await call('get_project_overview', { project: 'Trailhead' })).text).toContain(
			'From c/d (not synced yet)'
		);
	});
});
