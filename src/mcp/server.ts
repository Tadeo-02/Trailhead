// Trailhead's MCP server: lets AI coding agents read a project and work in it
// (pick up cards and to-dos, post progress, keep docs current) through the same
// data layer and validation as the web app. See AGENTS.md for how agents should use it.
import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import type { Db } from '#lib/server/todos.ts';
import {
	createList,
	createTodo,
	getListsWithTodos,
	getTodo,
	getUpcomingTodos,
	setTodoCompleted,
	updateTodo
} from '#lib/server/todos.ts';
import {
	addCardComment,
	createCard,
	createColumn,
	ensureBoard,
	getBoard,
	getCard,
	getCardDetail,
	moveCard,
	placeColumn,
	renameColumn,
	setCardLinks,
	setLabels,
	updateCard,
	type BoardCard,
	type CardDetail,
	type CardLinks,
	type LinkedCard
} from '#lib/server/cards.ts';
import {
	addComment,
	createMessage,
	getCategories,
	getMessage,
	getMessages
} from '#lib/server/messages.ts';
import {
	createDoc,
	getFolder,
	getFolderContents,
	getFolderTree,
	getItem,
	updateDoc
} from '#lib/server/docs.ts';
import { uploadPath } from '#lib/server/docs-storage.ts';
import { createEntry, getDueTodos, getEntriesInRange } from '#lib/server/schedule.ts';
import {
	getDueCheckins,
	getQuestions,
	getRecentAnswers,
	saveAnswer
} from '#lib/server/checkins.ts';
import { addToHill, getHill, moveOnHill } from '#lib/server/hill.ts';
import { getHistory } from '#lib/server/history.ts';
import { createProjectStore, parseProjectForm, type Project } from '#lib/server/project-store.ts';
import {
	criteriaList,
	criteriaText,
	labelKey,
	parseCardForm,
	parseColumnForm,
	parseLabels
} from '#lib/cards.ts';
import type { Card } from '#lib/server/db/schema.ts';
import { describeSchedule, latestAsked, parseAnswerForm } from '#lib/checkins.ts';
import { parseDocForm } from '#lib/docs.ts';
import { parseCommentForm, parseMessageForm } from '#lib/messages.ts';
import { parseEntryForm } from '#lib/schedule.ts';
import { addDays, isIsoDate, localIsoDate, parseListForm, parseTodoForm } from '#lib/todos.ts';
import { hillPhase, PHASE_LABEL } from '#lib/hill.ts';
import type { ToolKey } from '#lib/tools.ts';
import { projectOverview } from './overview.ts';
import {
	ToolError,
	enabledTools,
	findProject,
	formOf,
	jsonResult,
	pick,
	requireTool,
	run,
	textResult,
	valid
} from './refs.ts';

export interface TrailheadServerOptions {
	db: Db;
	/** Where Docs & Files uploads live, to read text files back. */
	uploadsDir: string;
	/** Today's date as YYYY-MM-DD; defaults to the local date at each call. */
	today?: () => string;
}

/** Text files up to this size are returned by read_doc; bigger or binary files only by name. */
const MAX_INLINE_FILE = 256 * 1024;
const TEXT_EXTENSIONS =
	/\.(md|markdown|txt|json|ya?ml|toml|csv|tsv|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|svelte|py|rs|go|sh|sql|env\.example|log|ini)$/i;

const INSTRUCTIONS = `Trailhead is the person's project manager for their software projects.
Start with list_projects, or get_project_overview for one project (create_project makes a new
one when the person asks for it). The overview shows to-do lists, the
card table, upcoming schedule, recent messages, docs and check-ins, with the ids the other
tools take. Projects, lists, columns and categories can also be named instead of using ids.
Typical loop: read the overview, pick up a card or to-do, move the card to the column for
work in progress, do the work, then complete the to-do or move the card to Done and post a
short progress note (comment on the card or a message, or answer a check-in). Cards double as
issues: get_card reads one with its comments and links; labels, parent and blockedBy are set
with add_card and update_card. Keep project docs current
with update_doc. Nothing here deletes data; ask the person to delete things in the app.
Dates are YYYY-MM-DD in the person's local time.`;

const projectArg = z
	.string()
	.min(1)
	.describe('Project id, or its name (case-insensitive; a unique part of the name also works).');
const dateArg = z.string().describe('Date as YYYY-MM-DD.');
const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

/** A project as agents see it. */
function projectView(p: Project, tools: ToolKey[]) {
	return {
		id: p.id,
		name: p.name,
		description: p.description,
		pinned: p.pinned,
		startsOn: p.startsOn,
		endsOn: p.endsOn,
		tools
	};
}

/** A card as agents see it: acceptance criteria as a list, in order (AC-1 first). */
function cardView(c: Card) {
	return {
		id: c.id,
		storyId: c.storyId,
		title: c.title,
		notes: c.notes,
		acceptanceCriteria: criteriaList(c.criteria),
		status: c.status,
		sideNote: c.sideNote,
		dueOn: c.dueOn
	};
}

/** A card on the board: its fields plus labels and links. */
function boardCardView(c: BoardCard) {
	return {
		...cardView(c),
		labels: c.labels,
		parentId: c.parentId,
		blockedBy: c.blockedBy,
		blocked: c.blocked
	};
}

function linkView(l: LinkedCard) {
	return { id: l.card.id, storyId: l.card.storyId, title: l.card.title, column: l.column.name };
}

/** One card with its column, labels, links and (optionally) comments. */
function detailView(d: CardDetail, withComments = true) {
	return {
		...cardView(d.card),
		column: d.column.name,
		columnId: d.column.id,
		labels: d.labels,
		parent: d.parent && linkView(d.parent),
		children: d.children.map(linkView),
		blockedBy: d.blockedBy.map((b) => ({ ...linkView(b), open: b.open })),
		blocking: d.blocking.map(linkView),
		blocked: d.blocked,
		...(withComments && {
			comments: d.comments.map((c) => ({
				id: c.id,
				body: c.body,
				createdAt: c.createdAt,
				updatedAt: c.updatedAt
			}))
		})
	};
}

const linkFields = {
	labels: z
		.array(z.string())
		.describe(
			'Free-form labels, e.g. ["bug", "ready-for-agent"]. Stored lowercase, no commas. Replaces the whole set; [] clears.'
		),
	parent: z
		.string()
		.describe('The card this one is part of (e.g. its spec): a card id or story id.'),
	blockedBy: z
		.array(z.string())
		.describe(
			'Cards this one waits for, as card ids or story ids. Replaces the whole list; [] clears. A blocker is open until it is in Done.'
		)
};

const storyFields = {
	storyId: z.string().describe('Short story id shown before the title, e.g. "HU-01".'),
	acceptanceCriteria: z
		.array(z.string())
		.describe(
			'Acceptance criteria in order, without labels: the app shows them as AC-1, AC-2… Replaces the whole list.'
		),
	status: z.string().describe('A short status note shown on the card, e.g. "Done in v0.2".'),
	sideNote: z.string().describe('A side note: a caveat, a link, a question to settle later.')
};

/** A to-do as agents see it. */
function todoView(t: {
	id: string;
	title: string;
	notes: string | null;
	dueOn: string | null;
	completedAt: Date | null;
}) {
	return {
		id: t.id,
		title: t.title,
		notes: t.notes,
		dueOn: t.dueOn,
		completed: t.completedAt !== null,
		completedAt: t.completedAt
	};
}

export function createTrailheadServer({
	db,
	uploadsDir,
	today = () => localIsoDate()
}: TrailheadServerOptions): McpServer {
	const server = new McpServer(
		{ name: 'trailhead', title: 'Trailhead', version: '0.1.0' },
		{ instructions: INSTRUCTIONS }
	);
	const projects = createProjectStore(db);

	function listOf(projectId: string, ref: string) {
		return pick(
			getListsWithTodos(db, projectId),
			ref,
			'to-do list',
			(l) => l.id,
			(l) => [l.name]
		);
	}

	function columnOf(projectId: string, ref: string) {
		ensureBoard(db, projectId);
		return pick(
			getBoard(db, projectId),
			ref,
			'column',
			(c) => c.id,
			(c) => [c.name, c.kind === 'not_now' ? 'not now' : c.kind]
		);
	}

	/** A card by id or by its story id ("HU-01"). */
	function cardOf(project: { id: string; name: string }, ref: string) {
		const cards = getBoard(db, project.id).flatMap((c) => c.cards);
		const names = (c: Card) => (c.storyId ? [c.storyId] : []);
		const wanted = ref.trim().toLowerCase();
		const known = cards.some(
			(c) => c.id === ref || names(c).some((n) => n.toLowerCase().includes(wanted))
		);
		// Without a match, don't list every card as an option: point at get_card_table instead.
		if (!known)
			throw new ToolError(
				`No card ${ref} in "${project.name}". Use a card id or story id from get_card_table.`
			);
		return getCard(db, project.id, pick(cards, ref, 'card', (c) => c.id, names).id)!;
	}

	/** Resolve parent and blocker refs to card ids, before anything is written. */
	function linksOf(
		project: { id: string; name: string },
		parent: string | null | undefined,
		blockedBy: string[] | undefined
	): CardLinks {
		return {
			parentId: parent === undefined || parent === null ? parent : cardOf(project, parent).card.id,
			blockerIds: blockedBy?.map((ref) => cardOf(project, ref).card.id)
		};
	}

	function columnView(c: { id: string; name: string; kind: string }) {
		return { id: c.id, name: c.name, kind: c.kind };
	}

	// ---- Projects ----

	server.registerTool(
		'list_projects',
		{
			title: 'List projects',
			description:
				'Every project in Trailhead with its id, description, dates and which tools are switched on. Pinned projects come first.',
			annotations: READ
		},
		() =>
			run(() =>
				jsonResult(
					projects
						.listProjects()
						.map((p) => projectView(p, enabledTools(projects.getProject(p.id)!)))
				)
			)
	);

	server.registerTool(
		'create_project',
		{
			title: 'Create project',
			description:
				'Make a new project, with every tool switched on. Use it only when the person asks for a new project, and check list_projects first so you do not make a second one for the same work. Only the person can rename or delete it, or switch its tools off, in the app.',
			inputSchema: z.object({
				name: z.string().describe('Project name, up to 100 characters.'),
				description: z
					.string()
					.optional()
					.describe('What the project is about, up to 500 characters.'),
				startsOn: dateArg.optional().describe('First day of the project, as YYYY-MM-DD.'),
				endsOn: dateArg
					.optional()
					.describe('Last day of the project, as YYYY-MM-DD. Needs startsOn; leave out if ongoing.')
			}),
			annotations: WRITE
		},
		(input) =>
			run(() => {
				const created = projects.createProject(valid(parseProjectForm(formOf(input))));
				return jsonResult(projectView(created, enabledTools(projects.getProject(created.id)!)));
			})
	);

	server.registerTool(
		'get_project_overview',
		{
			title: 'Project overview',
			description:
				'A Markdown brief of one project: open to-dos per list (with hill chart progress), every card table column, upcoming schedule, latest messages, docs and check-ins, with ids. Read this first.',
			inputSchema: z.object({ project: projectArg }),
			annotations: READ
		},
		({ project }) => run(() => textResult(projectOverview(db, findProject(db, project), today())))
	);

	server.registerTool(
		'get_agenda',
		{
			title: 'Agenda across projects',
			description:
				'What needs attention across all projects: open to-dos that are overdue or due within `days` (default 14), and check-in questions waiting for an answer.',
			inputSchema: z.object({
				days: z.number().int().min(0).max(365).default(14).describe('How far ahead to look.')
			}),
			annotations: READ
		},
		({ days }) =>
			run(() => {
				const now = today();
				return jsonResult({
					today: now,
					todos: getUpcomingTodos(db, { until: addDays(now, days), limit: 100 }),
					checkins: getDueCheckins(db, now)
				});
			})
	);

	// ---- To-dos ----

	server.registerTool(
		'list_todos',
		{
			title: 'List to-dos',
			description:
				"A project's to-do lists with their to-dos (notes included). Completed to-dos are left out unless asked for.",
			inputSchema: z.object({
				project: projectArg,
				list: z.string().optional().describe('Only this list (id or name).'),
				includeCompleted: z.boolean().default(false)
			}),
			annotations: READ
		},
		({ project, list, includeCompleted }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				const lists = list ? [listOf(p.id, list)] : getListsWithTodos(db, p.id);
				return jsonResult(
					lists.map((l) => ({
						id: l.id,
						name: l.name,
						description: l.description,
						open: l.open.map(todoView),
						...(includeCompleted
							? { completed: l.completed.map(todoView) }
							: { completedCount: l.completed.length })
					}))
				);
			})
	);

	server.registerTool(
		'create_todo_list',
		{
			title: 'Create a to-do list',
			description: 'Add a to-do list to a project, e.g. one per feature or milestone.',
			inputSchema: z.object({
				project: projectArg,
				name: z.string(),
				description: z.string().optional()
			}),
			annotations: WRITE
		},
		({ project, name, description }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				const input = valid(parseListForm(formOf({ name, description })));
				return jsonResult(createList(db, p.id, input));
			})
	);

	server.registerTool(
		'add_todo',
		{
			title: 'Add a to-do',
			description: 'Add a to-do at the bottom of a list.',
			inputSchema: z.object({
				project: projectArg,
				list: z.string().describe('List id or name.'),
				title: z.string(),
				notes: z.string().optional().describe('Details, in plain text or Markdown.'),
				dueOn: dateArg.optional()
			}),
			annotations: WRITE
		},
		({ project, list, title, notes, dueOn }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				const l = listOf(p.id, list);
				const input = valid(parseTodoForm(formOf({ title, notes, dueOn })));
				return jsonResult(todoView(createTodo(db, p.id, l.id, input)!));
			})
	);

	server.registerTool(
		'update_todo',
		{
			title: 'Update a to-do',
			description:
				"Change a to-do's title, notes or due date. Fields left out stay as they are; pass null to clear notes or the due date.",
			inputSchema: z.object({
				project: projectArg,
				todoId: z.string(),
				title: z.string().optional(),
				notes: z.string().nullable().optional(),
				dueOn: dateArg.nullable().optional()
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, todoId, title, notes, dueOn }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				const found = getTodo(db, p.id, todoId);
				if (!found) throw new ToolError(`No to-do ${todoId} in "${p.name}".`);
				const t = found.todo;
				const input = valid(
					parseTodoForm(
						formOf({
							title: title ?? t.title,
							notes: notes === undefined ? t.notes : notes,
							dueOn: dueOn === undefined ? t.dueOn : dueOn
						})
					)
				);
				updateTodo(db, p.id, todoId, input);
				return jsonResult(todoView(getTodo(db, p.id, todoId)!.todo));
			})
	);

	server.registerTool(
		'complete_todo',
		{
			title: 'Complete a to-do',
			description: 'Check off a to-do, or reopen it with completed: false.',
			inputSchema: z.object({
				project: projectArg,
				todoId: z.string(),
				completed: z.boolean().default(true)
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, todoId, completed }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				if (!setTodoCompleted(db, p.id, todoId, completed))
					throw new ToolError(`No to-do ${todoId} in "${p.name}".`);
				return jsonResult(todoView(getTodo(db, p.id, todoId)!.todo));
			})
	);

	server.registerTool(
		'move_on_hill',
		{
			title: 'Move a list on the hill chart',
			description:
				'Set how far along a to-do list is on the hill chart: 0–50 is figuring it out (approach still unknown), 50 is the top, 50–100 is making it happen, 100 is done. Puts the list on the hill if it is not there yet.',
			inputSchema: z.object({
				project: projectArg,
				list: z.string().describe('List id or name.'),
				position: z.number().min(0).max(100)
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, list, position }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'todos');
				const l = listOf(p.id, list);
				const onHill = getHill(db, p.id).lists.some((h) => h.listId === l.id);
				if (onHill) moveOnHill(db, p.id, l.id, position);
				else addToHill(db, p.id, l.id, position);
				const placed = getHill(db, p.id).lists.find((h) => h.listId === l.id)!;
				return jsonResult({
					list: l.name,
					position: placed.position,
					phase: PHASE_LABEL[hillPhase(placed.position)]
				});
			})
	);

	// ---- Card Table ----

	server.registerTool(
		'get_card_table',
		{
			title: 'Get the card table',
			description:
				"A project's card table: every column left to right (Triage, the person's own columns, Done, Not now) with its cards. Cards carry their notes, labels, parentId, blockedBy (card ids) and blocked (true while a blocker is not in Done), and story map fields when set: story id, acceptance criteria, status and side note. Pass a label to see only the cards that have it. For one card with its comments, use get_card.",
			inputSchema: z.object({
				project: projectArg,
				label: z
					.string()
					.optional()
					.describe('Only cards with this label, e.g. "ready-for-agent". Every column still shows.')
			}),
			annotations: READ
		},
		({ project, label }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				ensureBoard(db, p.id);
				return jsonResult(
					getBoard(db, p.id, { label: labelKey(label) }).map((c) => ({
						...columnView(c),
						cards: c.cards.map(boardCardView)
					}))
				);
			})
	);

	server.registerTool(
		'get_card',
		{
			title: 'Get a card',
			description:
				'One card by id or story id ("T-04"), as an issue: its fields, column, labels, parent and children, the cards it is blocked by (each with whether it is still open) and the cards it blocks, and its comments, oldest first.',
			inputSchema: z.object({
				project: projectArg,
				cardId: z.string().describe('Card id, or its story id such as "HU-01".')
			}),
			annotations: READ
		},
		({ project, cardId }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const { card } = cardOf(p, cardId);
				return jsonResult(detailView(getCardDetail(db, p.id, card.id)!));
			})
	);

	server.registerTool(
		'comment_on_card',
		{
			title: 'Comment on a card',
			description:
				"Add a comment to a card: progress, a question, a decision, or why it was closed. Body is Markdown. Comments can't be edited or deleted here, and they show as the person's, so sign longer ones.",
			inputSchema: z.object({
				project: projectArg,
				cardId: z.string().describe('Card id, or its story id such as "HU-01".'),
				body: z.string().describe('Markdown.')
			}),
			annotations: WRITE
		},
		({ project, cardId, body }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const { card } = cardOf(p, cardId);
				const input = valid(parseCommentForm(formOf({ body })));
				return jsonResult(addCardComment(db, p.id, card.id, input.body)!);
			})
	);

	server.registerTool(
		'add_column',
		{
			title: 'Add a column',
			description:
				'Add one of the person\'s own columns to the card table, e.g. "In progress", or an activity of a story map ("Sign up", "Play", "Finish"). It goes last among them, just before Done, unless a position is given.',
			inputSchema: z.object({
				project: projectArg,
				name: z.string(),
				position: z
					.number()
					.int()
					.min(0)
					.optional()
					.describe("0-based place among the person's own columns; leave out for last.")
			}),
			annotations: WRITE
		},
		({ project, name, position }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				ensureBoard(db, p.id);
				const input = valid(parseColumnForm(formOf({ name })));
				const created = createColumn(db, p.id, input);
				if (position !== undefined) placeColumn(db, p.id, created.id, position);
				return jsonResult(getBoard(db, p.id).map(columnView));
			})
	);

	server.registerTool(
		'update_column',
		{
			title: 'Rename or move a column',
			description:
				"Rename a column (built-in ones too), or move one of the person's own columns to another place. Triage, Done and Not now always stay where they are. Returns every column in order.",
			inputSchema: z.object({
				project: projectArg,
				column: z.string().describe('Column id or name, or triage / done / not now.'),
				name: z.string().optional().describe('New name.'),
				position: z
					.number()
					.int()
					.min(0)
					.optional()
					.describe("New 0-based place among the person's own columns.")
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, column, name, position }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const col = columnOf(p.id, column);
				if (position !== undefined && col.kind !== 'custom')
					throw new ToolError(`"${col.name}" is built in and keeps its place; only rename it.`);
				if (name !== undefined)
					renameColumn(db, p.id, col.id, valid(parseColumnForm(formOf({ name }))));
				if (position !== undefined) placeColumn(db, p.id, col.id, position);
				return jsonResult(getBoard(db, p.id).map(columnView));
			})
	);

	server.registerTool(
		'add_card',
		{
			title: 'Add a card',
			description:
				'Add a card to the bottom of a column (Triage unless a column is given): a bug, feature, task or issue, or a user story of a story map, with its story id, the "As a…, I want…, so that…" text in notes, acceptance criteria, a status note and a side note. It can carry labels, a parent card and the cards it is blocked by.',
			inputSchema: z.object({
				project: projectArg,
				title: z.string(),
				notes: z
					.string()
					.optional()
					.describe('Details, or the user story text, in plain text or Markdown.'),
				dueOn: dateArg.optional(),
				column: z
					.string()
					.optional()
					.describe('Column id or name, or triage / done / not now. Defaults to Triage.'),
				storyId: storyFields.storyId.optional(),
				acceptanceCriteria: storyFields.acceptanceCriteria.optional(),
				status: storyFields.status.optional(),
				sideNote: storyFields.sideNote.optional(),
				labels: linkFields.labels.optional(),
				parent: linkFields.parent.optional(),
				blockedBy: linkFields.blockedBy.optional()
			}),
			annotations: WRITE
		},
		({
			project,
			title,
			notes,
			dueOn,
			column,
			storyId,
			acceptanceCriteria,
			status,
			sideNote,
			labels,
			parent,
			blockedBy
		}) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const col = columnOf(p.id, column ?? 'triage');
				const tags = labels && valid(parseLabels(labels)).labels;
				const links = linksOf(p, parent, blockedBy);
				const input = valid(
					parseCardForm(
						formOf({
							title,
							notes,
							dueOn,
							storyId,
							status,
							sideNote,
							criteria: criteriaText(acceptanceCriteria)
						})
					)
				);
				const created = createCard(db, p.id, col.id, input)!;
				const problem = setCardLinks(db, p.id, created.id, links);
				if (problem) throw new ToolError(problem);
				if (tags) setLabels(db, p.id, created.id, tags);
				return jsonResult(detailView(getCardDetail(db, p.id, created.id)!, false));
			})
	);

	server.registerTool(
		'update_card',
		{
			title: 'Update a card',
			description:
				"Change a card's title, notes, due date, story map fields, labels, parent or blockers. Fields left out stay as they are; pass null to clear one ([] for labels and blockedBy). To add a comment, use comment_on_card instead of editing notes.",
			inputSchema: z.object({
				project: projectArg,
				cardId: z.string().describe('Card id, or its story id such as "HU-01".'),
				title: z.string().optional(),
				notes: z.string().nullable().optional(),
				dueOn: dateArg.nullable().optional(),
				storyId: storyFields.storyId.nullable().optional(),
				acceptanceCriteria: storyFields.acceptanceCriteria.nullable().optional(),
				status: storyFields.status.nullable().optional(),
				sideNote: storyFields.sideNote.nullable().optional(),
				labels: linkFields.labels.optional(),
				parent: linkFields.parent.nullable().optional(),
				blockedBy: linkFields.blockedBy.optional()
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, cardId, title, acceptanceCriteria, labels, parent, blockedBy, ...fields }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const c = cardOf(p, cardId).card;
				const keep = <K extends 'notes' | 'dueOn' | 'storyId' | 'status' | 'sideNote'>(key: K) =>
					fields[key] === undefined ? c[key] : fields[key];
				const input = valid(
					parseCardForm(
						formOf({
							title: title ?? c.title,
							notes: keep('notes'),
							dueOn: keep('dueOn'),
							storyId: keep('storyId'),
							status: keep('status'),
							sideNote: keep('sideNote'),
							criteria:
								acceptanceCriteria === undefined ? c.criteria : criteriaText(acceptanceCriteria)
						})
					)
				);
				const tags = labels && valid(parseLabels(labels)).labels;
				if (parent !== undefined || blockedBy !== undefined) {
					const problem = setCardLinks(db, p.id, c.id, linksOf(p, parent, blockedBy));
					if (problem) throw new ToolError(problem);
				}
				updateCard(db, p.id, c.id, input, tags);
				return jsonResult(detailView(getCardDetail(db, p.id, c.id)!, false));
			})
	);

	server.registerTool(
		'move_card',
		{
			title: 'Move a card',
			description:
				'Move a card to another column (or within its column), e.g. into an "In progress" column when starting work and to Done when finished, or to reorder stories by priority under an activity.',
			inputSchema: z.object({
				project: projectArg,
				cardId: z.string().describe('Card id, or its story id such as "HU-01".'),
				column: z.string().describe('Column id or name, or triage / done / not now.'),
				position: z
					.number()
					.int()
					.min(0)
					.optional()
					.describe('0-based place in the column; leave out for the bottom.')
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, cardId, column, position }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'cards');
				const col = columnOf(p.id, column);
				const { card } = cardOf(p, cardId);
				moveCard(db, p.id, card.id, col.id, position ?? Number.MAX_SAFE_INTEGER);
				const after = getCard(db, p.id, card.id)!;
				return jsonResult({ ...cardView(after.card), column: after.column.name });
			})
	);

	// ---- Message Board ----

	server.registerTool(
		'list_messages',
		{
			title: 'List messages',
			description:
				"A project's message board, newest activity first, with categories and comment counts. Use read_message for bodies.",
			inputSchema: z.object({
				project: projectArg,
				category: z.string().optional().describe('Only this category (id or name).')
			}),
			annotations: READ
		},
		({ project, category }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'messages');
				const categoryId = category
					? pick(
							getCategories(db, p.id),
							category,
							'category',
							(c) => c.id,
							(c) => [c.name]
						).id
					: undefined;
				return jsonResult({
					categories: getCategories(db, p.id).map(({ id, name }) => ({ id, name })),
					messages: getMessages(db, p.id, { categoryId }).map((m) => ({
						id: m.id,
						title: m.title,
						category: m.category?.name ?? null,
						createdAt: m.createdAt,
						lastActivityAt: m.lastActivityAt,
						commentCount: m.commentCount
					}))
				});
			})
	);

	server.registerTool(
		'read_message',
		{
			title: 'Read a message',
			description: 'One message board post with its Markdown body and every comment, oldest first.',
			inputSchema: z.object({ project: projectArg, messageId: z.string() }),
			annotations: READ
		},
		({ project, messageId }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'messages');
				const m = getMessage(db, p.id, messageId);
				if (!m) throw new ToolError(`No message ${messageId} in "${p.name}".`);
				return jsonResult({ ...m, category: m.category?.name ?? null });
			})
	);

	server.registerTool(
		'post_message',
		{
			title: 'Post a message',
			description:
				'Post to the message board: a status update, a proposal, release notes or a question for the person. Body is Markdown.',
			inputSchema: z.object({
				project: projectArg,
				title: z.string(),
				body: z.string().describe('Markdown.'),
				category: z.string().optional().describe('Existing category id or name.')
			}),
			annotations: WRITE
		},
		({ project, title, body, category }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'messages');
				const categoryId = category
					? pick(
							getCategories(db, p.id),
							category,
							'category',
							(c) => c.id,
							(c) => [c.name]
						).id
					: null;
				const input = valid(parseMessageForm(formOf({ title, body, categoryId })));
				return jsonResult(createMessage(db, p.id, input));
			})
	);

	server.registerTool(
		'comment_on_message',
		{
			title: 'Comment on a message',
			description: 'Reply to a message board post. Body is Markdown.',
			inputSchema: z.object({
				project: projectArg,
				messageId: z.string(),
				body: z.string().describe('Markdown.')
			}),
			annotations: WRITE
		},
		({ project, messageId, body }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'messages');
				const input = valid(parseCommentForm(formOf({ body })));
				const comment = addComment(db, p.id, messageId, input.body);
				if (!comment) throw new ToolError(`No message ${messageId} in "${p.name}".`);
				return jsonResult(comment);
			})
	);

	// ---- Docs & Files ----

	server.registerTool(
		'list_docs',
		{
			title: 'List docs and files',
			description:
				"A project's folder tree and what sits in one folder (the top level by default): docs, uploaded files and external links.",
			inputSchema: z.object({
				project: projectArg,
				folderId: z.string().optional().describe('Folder id; leave out for the top level.')
			}),
			annotations: READ
		},
		({ project, folderId }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'docs');
				if (folderId && !getFolder(db, p.id, folderId))
					throw new ToolError(`No folder ${folderId} in "${p.name}".`);
				const contents = getFolderContents(db, p.id, folderId ?? null);
				return jsonResult({
					folders: getFolderTree(db, p.id).map((f) => ({
						id: f.id,
						path: f.path.map((x) => x.name).join(' / ')
					})),
					items: contents.items.map((i) => ({
						id: i.id,
						kind: i.kind,
						title: i.title,
						url: i.url,
						fileName: i.fileName,
						updatedAt: i.updatedAt ?? i.createdAt
					}))
				});
			})
	);

	server.registerTool(
		'read_doc',
		{
			title: 'Read a doc',
			description:
				'Read one item from Docs & Files: a doc returns its Markdown body, a link its URL and note, and an uploaded text file (code, Markdown, JSON…) up to 256 KB its contents.',
			inputSchema: z.object({ project: projectArg, itemId: z.string() }),
			annotations: READ
		},
		({ project, itemId }) =>
			run(async () => {
				const p = findProject(db, project);
				requireTool(p, 'docs');
				const item = getItem(db, p.id, itemId);
				if (!item) throw new ToolError(`No doc or file ${itemId} in "${p.name}".`);
				if (item.kind !== 'file') return jsonResult(item);
				const isText =
					item.mimeType?.startsWith('text/') ||
					/json|xml|yaml|javascript|typescript|sql/.test(item.mimeType ?? '') ||
					TEXT_EXTENSIONS.test(item.fileName ?? '');
				let contents: string | null = null;
				let note = 'Binary file: only its details are available here.';
				if (isText && (item.size ?? 0) <= MAX_INLINE_FILE) {
					try {
						contents = await readFile(uploadPath(uploadsDir, p.id, item.id), 'utf8');
						note = '';
					} catch {
						note = 'The file is missing from the uploads folder.';
					}
				} else if (isText) {
					note = 'Text file too large to return here (over 256 KB).';
				}
				return jsonResult({ ...item, contents, ...(note ? { note } : {}) });
			})
	);

	server.registerTool(
		'create_doc',
		{
			title: 'Create a doc',
			description:
				'Write a new Markdown doc in Docs & Files: a spec, design note, ADR, runbook or changelog.',
			inputSchema: z.object({
				project: projectArg,
				title: z.string(),
				body: z.string().describe('Markdown.'),
				folderId: z.string().optional().describe('Folder id; leave out for the top level.')
			}),
			annotations: WRITE
		},
		({ project, title, body, folderId }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'docs');
				if (folderId && !getFolder(db, p.id, folderId))
					throw new ToolError(`No folder ${folderId} in "${p.name}".`);
				const input = valid(parseDocForm(formOf({ title, body })));
				return jsonResult(createDoc(db, p.id, folderId ?? null, input));
			})
	);

	server.registerTool(
		'update_doc',
		{
			title: 'Update a doc',
			description:
				"Replace a Markdown doc's title and/or body. Read it first and send the whole new body; fields left out stay as they are.",
			inputSchema: z.object({
				project: projectArg,
				itemId: z.string(),
				title: z.string().optional(),
				body: z.string().optional().describe('The whole new Markdown body.')
			}),
			annotations: { ...WRITE, idempotentHint: true }
		},
		({ project, itemId, title, body }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'docs');
				const item = getItem(db, p.id, itemId);
				if (!item || item.kind !== 'doc')
					throw new ToolError(
						`No doc ${itemId} in "${p.name}" (files and links can't be edited here).`
					);
				const input = valid(
					parseDocForm(formOf({ title: title ?? item.title, body: body ?? item.body }))
				);
				updateDoc(db, p.id, itemId, input);
				return jsonResult(getItem(db, p.id, itemId));
			})
	);

	// ---- Schedule ----

	server.registerTool(
		'get_schedule',
		{
			title: 'Get the schedule',
			description:
				"A project's events, milestones and to-do due dates between two dates (default: today to 60 days out).",
			inputSchema: z.object({
				project: projectArg,
				from: dateArg.optional(),
				to: dateArg.optional()
			}),
			annotations: READ
		},
		({ project, from, to }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'schedule');
				const start = from ?? today();
				const end = to ?? addDays(start, 60);
				if (!isIsoDate(start) || !isIsoDate(end) || end < start)
					throw new ToolError('Use YYYY-MM-DD dates with `to` on or after `from`.');
				return jsonResult({
					from: start,
					to: end,
					project: { startsOn: p.startsOn, endsOn: p.endsOn },
					entries: getEntriesInRange(db, p.id, start, end),
					todosDue: getDueTodos(db, p.id, { from: start, to: end })
				});
			})
	);

	server.registerTool(
		'add_schedule_entry',
		{
			title: 'Add to the schedule',
			description:
				'Put an event (a release, demo or meeting, optionally with times and an end date) or a milestone (a one-day marker such as a deadline) on the project calendar.',
			inputSchema: z.object({
				project: projectArg,
				kind: z.enum(['event', 'milestone']).default('event'),
				title: z.string(),
				startsOn: dateArg,
				endsOn: dateArg.optional().describe('Inclusive last day, for events over several days.'),
				startTime: z.string().optional().describe('HH:MM, 24-hour. Leave out for all day.'),
				endTime: z.string().optional().describe('HH:MM, 24-hour.'),
				notes: z.string().optional()
			}),
			annotations: WRITE
		},
		({ project, ...entry }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'schedule');
				const input = valid(parseEntryForm(formOf(entry)));
				return jsonResult(createEntry(db, p.id, input));
			})
	);

	// ---- Check-ins ----

	server.registerTool(
		'list_checkins',
		{
			title: 'List check-ins',
			description:
				'A project\'s recurring check-in questions (e.g. "What did you work on today?"), which are waiting for an answer, and the latest answers.',
			inputSchema: z.object({ project: projectArg }),
			annotations: READ
		},
		({ project }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'checkins');
				return jsonResult({
					questions: getQuestions(db, p.id, today()).map((q) => ({
						id: q.id,
						prompt: q.prompt,
						schedule: describeSchedule(q),
						paused: q.paused,
						waitingForAnswerOn: q.dueOn,
						nextOn: q.nextOn
					})),
					recentAnswers: getRecentAnswers(db, p.id, 10).map((a) => ({
						questionId: a.questionId,
						prompt: a.prompt,
						askedOn: a.askedOn,
						body: a.body
					}))
				});
			})
	);

	server.registerTool(
		'answer_checkin',
		{
			title: 'Answer a check-in',
			description:
				'Answer a check-in question, e.g. with a summary of the work done. Answers the day it is waiting on (or the latest day it was asked); answering a day again replaces that answer. Body is Markdown.',
			inputSchema: z.object({
				project: projectArg,
				questionId: z.string(),
				body: z.string().describe('Markdown.'),
				askedOn: dateArg.optional().describe('The day being answered; usually leave out.')
			}),
			annotations: WRITE
		},
		({ project, questionId, body, askedOn }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'checkins');
				const now = today();
				const question = getQuestions(db, p.id, now).find((q) => q.id === questionId);
				if (!question) throw new ToolError(`No check-in question ${questionId} in "${p.name}".`);
				const day = askedOn ?? question.dueOn ?? latestAsked(question, now);
				if (!day) throw new ToolError('This question has not been asked yet.');
				const input = valid(parseAnswerForm(formOf({ body, askedOn: day })));
				const saved = saveAnswer(db, p.id, questionId, input, now);
				if (!saved.ok) throw new ToolError(`The question was not asked on ${day}.`);
				return jsonResult({ ...saved.answer, prompt: question.prompt });
			})
	);

	// ---- Version history ----

	server.registerTool(
		'get_version_history',
		{
			title: 'Get the version history',
			description:
				"What changed in the project's linked GitHub repository: merged pull requests and direct commits in plain words, grouped by release (or by week) and by kind (New, Fixed, Improved, Other changes, Behind the scenes). Read it to write release notes, a status update or a check-in answer. Shows what the app last synced; syncing happens in the app.",
			inputSchema: z.object({
				project: projectArg,
				periods: z
					.number()
					.int()
					.min(1)
					.max(50)
					.optional()
					.describe('How many releases or weeks, newest first (default 3).')
			}),
			annotations: READ
		},
		({ project, periods }) =>
			run(() => {
				const p = findProject(db, project);
				requireTool(p, 'history');
				const history = getHistory(db, p.id, today());
				if (!history.source)
					throw new ToolError(
						`"${p.name}" doesn't follow a GitHub repository yet; link one on its Version history page.`
					);
				return jsonResult({
					repo: history.source.repo,
					branch: history.source.defaultBranch,
					syncedAt: history.source.syncedAt,
					syncError: history.source.error,
					periods: history.periods.slice(0, periods ?? 3).map((period) => ({
						title: period.title,
						kind: period.kind,
						date: period.date,
						url: period.url,
						summary: period.headline,
						sections: period.sections.map((section) => ({
							kind: section.label,
							changes: section.entries.map((e) => ({
								title: e.title,
								area: e.scope,
								breaking: e.breaking,
								details: e.summary,
								ref: e.kind === 'pr' ? `#${e.number}` : e.sha,
								url: e.url,
								at: e.at
							}))
						}))
					}))
				});
			})
	);

	return server;
}
