// A project's state as one Markdown brief: what an agent reads first to get its bearings.
import type { Db } from '#lib/server/todos.ts';
import { getListsWithTodos } from '#lib/server/todos.ts';
import { ensureBoard, getBoard } from '#lib/server/cards.ts';
import { cardLabel, criteriaList } from '#lib/cards.ts';
import { getMessages } from '#lib/server/messages.ts';
import { getFolderContents, getFolderTree } from '#lib/server/docs.ts';
import { getDueTodos, getUpcomingEntries } from '#lib/server/schedule.ts';
import { getQuestions } from '#lib/server/checkins.ts';
import { getHill } from '#lib/server/hill.ts';
import { getHistory } from '#lib/server/history.ts';
import type { ProjectWithTools } from '#lib/server/project-store.ts';
import { describeSchedule } from '#lib/checkins.ts';
import { hillPhase, PHASE_LABEL } from '#lib/hill.ts';
import { addDays } from '#lib/todos.ts';
import { enabledTools } from './refs.ts';

/** How many done or "Not now" cards to name before just counting the rest. */
const SHOWN_PARKED = 5;

const due = (dueOn: string | null) => (dueOn ? ` (due ${dueOn})` : '');
const id = (value: string) => ` \`${value}\``;
const oneLine = (text: string, max = 140) => {
	const flat = text.replace(/\s+/g, ' ').trim();
	return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

export function projectOverview(db: Db, project: ProjectWithTools, today: string): string {
	const on = new Set(enabledTools(project));
	const out: string[] = [`# ${project.name}${id(project.id)}`, ''];
	if (project.description) out.push(project.description, '');
	const dates = project.startsOn
		? `Runs ${project.startsOn} → ${project.endsOn ?? 'ongoing'}.`
		: 'No dates set.';
	out.push(
		`${dates} Today is ${today}. Tools on: ${[...on].join(', ') || 'none'}.`,
		'',
		'Ids are in backticks; pass them (or names) to the other Trailhead tools.',
		''
	);

	if (on.has('todos')) {
		const lists = getListsWithTodos(db, project.id);
		const hill = new Map(getHill(db, project.id).lists.map((l) => [l.listId, l.position]));
		out.push('## To-dos', '');
		if (lists.length === 0) out.push('_No lists yet._', '');
		for (const list of lists) {
			const total = list.open.length + list.completed.length;
			const position = hill.get(list.id);
			const onHill =
				position === undefined
					? ''
					: ` · hill ${position}/100, ${PHASE_LABEL[hillPhase(position)].toLowerCase()}`;
			out.push(`### ${list.name}${id(list.id)} — ${list.completed.length}/${total} done${onHill}`);
			if (list.description) out.push(oneLine(list.description, 300));
			for (const t of list.open) out.push(`- [ ] ${t.title}${due(t.dueOn)}${id(t.id)}`);
			if (list.open.length === 0) out.push('_Nothing open._');
			out.push('');
		}
	}

	if (on.has('cards')) {
		ensureBoard(db, project.id);
		out.push('## Card Table', '');
		for (const column of getBoard(db, project.id)) {
			const parked = column.kind === 'done' || column.kind === 'not_now';
			out.push(`### ${column.name}${id(column.id)} — ${column.cards.length} cards`);
			const shown = parked ? column.cards.slice(-SHOWN_PARKED) : column.cards;
			for (const c of shown) {
				const status = c.status ? ` — ${c.status}` : '';
				const ac = criteriaList(c.criteria).length;
				const criteria = ac ? ` (${ac} AC)` : '';
				const labels = c.labels.map((l) => ` #${l}`).join('');
				const blocked = c.blocked ? ' [blocked]' : '';
				out.push(
					`- ${cardLabel(c)}${blocked}${labels}${status}${criteria}${due(c.dueOn)}${id(c.id)}`
				);
			}
			if (shown.length < column.cards.length)
				out.push(`- …and ${column.cards.length - shown.length} more`);
			out.push('');
		}
	}

	if (on.has('schedule')) {
		const entries = getUpcomingEntries(db, project.id, today, 10);
		const todos = getDueTodos(db, project.id, { from: today, to: addDays(today, 30) }).filter(
			(t) => !t.done
		);
		out.push('## Schedule (upcoming)', '');
		if (entries.length === 0 && todos.length === 0) out.push('_Nothing coming up._');
		for (const e of entries) {
			const when = e.endsOn ? `${e.startsOn} → ${e.endsOn}` : e.startsOn;
			const time = e.startTime ? ` ${e.startTime}${e.endTime ? `–${e.endTime}` : ''}` : '';
			out.push(`- ${when}${time} · ${e.kind}: ${e.title}${id(e.id)}`);
		}
		for (const t of todos) out.push(`- ${t.dueOn} · to-do due: ${t.title} (${t.listName})`);
		out.push('');
	}

	if (on.has('messages')) {
		const messages = getMessages(db, project.id).slice(0, 8);
		out.push('## Message Board (latest)', '');
		if (messages.length === 0) out.push('_No messages yet._');
		for (const m of messages) {
			const category = m.category ? `[${m.category.name}] ` : '';
			const comments = m.commentCount ? ` · ${m.commentCount} comments` : '';
			out.push(
				`- ${category}${m.title} · ${m.lastActivityAt.toISOString().slice(0, 10)}${comments}${id(m.id)}`
			);
		}
		out.push('');
	}

	if (on.has('docs')) {
		out.push('## Docs & Files', '');
		const folders = [
			{ id: null as string | null, label: '' },
			...getFolderTree(db, project.id).map((f) => ({
				id: f.id,
				label: f.path.map((p) => p.name).join(' / ')
			}))
		];
		let count = 0;
		for (const folder of folders) {
			for (const item of getFolderContents(db, project.id, folder.id).items) {
				if (++count > 40) break;
				const where = folder.label ? `${folder.label} / ` : '';
				out.push(`- ${item.kind}: ${where}${item.title}${id(item.id)}`);
			}
		}
		if (count === 0) out.push('_Empty._');
		else if (count > 40) out.push('- …more in list_docs');
		out.push('');
	}

	if (on.has('checkins')) {
		const questions = getQuestions(db, project.id, today);
		out.push('## Check-ins', '');
		if (questions.length === 0) out.push('_No questions yet._');
		for (const q of questions) {
			const status = q.paused
				? 'paused'
				: q.dueOn
					? `waiting for an answer for ${q.dueOn}`
					: `next ${q.nextOn}`;
			out.push(`- "${q.prompt}" · ${describeSchedule(q)} · ${status}${id(q.id)}`);
		}
		out.push('');
	}

	if (on.has('history')) {
		const { source, periods } = getHistory(db, project.id, today);
		out.push('## Version history', '');
		if (!source) out.push('_No repository linked._');
		else {
			const synced = source.syncedAt ? `synced ${source.syncedAt.toISOString()}` : 'not synced yet';
			out.push(`From ${source.repo} (${synced}). More in get_version_history.`);
			for (const period of periods.slice(0, 2)) {
				out.push(`- ${period.title}: ${period.headline}`);
				const news = period.sections.find((s) => s.category === 'new')?.entries ?? [];
				for (const e of news.slice(0, 5)) out.push(`  - New: ${e.title}`);
			}
		}
		out.push('');
	}

	return out.join('\n').trimEnd() + '\n';
}
