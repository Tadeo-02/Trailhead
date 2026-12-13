import { beforeEach, describe, expect, it } from 'vitest';
import { message, messageComment, project, projectTool, scheduleEntry } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	getHey,
	getSettings,
	markAllRead,
	markMessageRead,
	markRead,
	markUnread,
	saveSettings
} from './hey';
import { createQuestion, saveAnswer } from './checkins';
import { createList, createTodo, setTodoCompleted, updateTodo, type Db } from './todos';

// Tuesday Dec 15 2026, noon local time.
const now = new Date(2026, 11, 15, 12);
const blank = { notes: null, dueOn: null };

describe('Hey! inbox', () => {
	let db: Db;
	let projectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
	});

	function addTodo(title: string, dueOn: string | null) {
		const list = createList(db, projectId, { name: 'Launch', description: null });
		return createTodo(db, projectId, list.id, { ...blank, title, dueOn })!;
	}

	function addComment(body: string, createdAt: Date) {
		const msg = db.insert(message).values({ projectId, title: 'Kickoff' }).returning().get();
		const c = db
			.insert(messageComment)
			.values({ messageId: msg.id, body, createdAt })
			.returning()
			.get();
		return { msg, c };
	}

	it('collects overdue and due-today to-dos, but not later or done ones', () => {
		addTodo('Late', '2026-12-10');
		addTodo('Today', '2026-12-15');
		addTodo('Later', '2026-12-16');
		addTodo('Undated', null);
		const done = addTodo('Done', '2026-12-01');
		setTodoCompleted(db, projectId, done.id, true);

		const hey = getHey(db, now);
		expect(hey.items.map((i) => [i.title, i.kind])).toEqual([
			['Today', 'due'],
			['Late', 'overdue']
		]);
		expect(hey.items[1].detail).toContain('Overdue since');
		expect(hey.unread).toBe(2);
	});

	it("includes today's schedule entries, multi-day ones too", () => {
		db.insert(scheduleEntry)
			.values([
				{
					projectId,
					title: 'Standup',
					startsOn: '2026-12-15',
					startTime: '09:00',
					endTime: '09:15'
				},
				{ projectId, title: 'Offsite', startsOn: '2026-12-14', endsOn: '2026-12-16' },
				{ projectId, title: 'Beta', kind: 'milestone', startsOn: '2026-12-15' },
				{ projectId, title: 'Yesterday', startsOn: '2026-12-14' },
				{ projectId, title: 'Tomorrow', startsOn: '2026-12-16' }
			])
			.run();
		const items = getHey(db, now).items;
		expect(items.map((i) => i.title).sort()).toEqual(['Beta', 'Offsite', 'Standup']);
		expect(items.find((i) => i.title === 'Standup')!.detail).toBe('Today · 9am – 9:15am');
		expect(items.find((i) => i.title === 'Beta')!.kind).toBe('milestone');
	});

	it('includes recent comments only', () => {
		addComment('**Looks** good', new Date(2026, 11, 14));
		addComment('Old news', new Date(2026, 10, 1));
		const items = getHey(db, now).items;
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			kind: 'comment',
			title: 'New comment on “Kickoff”',
			detail: 'Looks good'
		});
	});

	it('skips tools the project switched off', () => {
		addTodo('Late', '2026-12-10');
		db.insert(projectTool).values({ projectId, tool: 'todos', enabled: false }).run();
		expect(getHey(db, now).items).toEqual([]);
	});

	it('tracks read state', () => {
		addTodo('Late', '2026-12-10');
		addTodo('Today', '2026-12-15');
		const [first] = getHey(db, now).items;

		markRead(db, [first.key], now);
		let hey = getHey(db, now);
		expect(hey.unread).toBe(1);
		expect(hey.items.find((i) => i.key === first.key)!.read).toBe(true);

		markUnread(db, first.key);
		expect(getHey(db, now).unread).toBe(2);

		markAllRead(db, now);
		hey = getHey(db, now);
		expect(hey.unread).toBe(0);
		expect(hey.items).toHaveLength(2);
	});

	it('brings a to-do back when its due date moves', () => {
		const t = addTodo('Late', '2026-12-10');
		markAllRead(db, now);
		updateTodo(db, projectId, t.id, { ...blank, title: 'Late', dueOn: '2026-12-12' });
		expect(getHey(db, now).unread).toBe(1);
	});

	it('marks comments read when their message is seen', () => {
		const { msg } = addComment('Hi', new Date(2026, 11, 15, 9));
		markMessageRead(db, msg.id, now);
		expect(getHey(db, now).unread).toBe(0);
	});

	it('asks unanswered check-ins until they are answered', () => {
		const q = createQuestion(
			db,
			projectId,
			{ prompt: 'What did you work on today?', cadence: 'daily', weekday: 1 },
			'2026-12-15'
		);
		let items = getHey(db, now).items;
		expect(items.map((i) => [i.kind, i.title, i.detail, i.key])).toEqual([
			['checkin', 'What did you work on today?', 'Asked today', `checkin:${q.id}:2026-12-15`]
		]);

		saveAnswer(db, projectId, q.id, { askedOn: '2026-12-15', body: 'Hey! inbox' }, '2026-12-15');
		items = getHey(db, now).items;
		expect(items).toEqual([]);
	});

	it('takes extra providers', () => {
		const hey = getHey(db, now, [
			() => [
				{
					key: 'checkin:q1:2026-12-15',
					kind: 'checkin',
					title: 'What did you work on today?',
					detail: 'Due today',
					projectId,
					projectName: 'Website',
					at: now,
					target: { type: 'checkin', projectId, questionId: 'x' }
				}
			]
		]);
		expect(hey.items.map((i) => i.kind)).toEqual(['checkin']);
	});

	it('saves focus settings and reports the pause', () => {
		expect(getSettings(db).quietEnabled).toBe(false);
		saveSettings(db, { quietEnabled: true, quietStart: '11:00', quietEnd: '13:00' });
		expect(getHey(db, now).pausedUntil).toEqual(new Date(2026, 11, 15, 13));

		const later = new Date(2026, 11, 15, 16);
		saveSettings(db, { pausedUntil: later });
		expect(getSettings(db)).toMatchObject({ quietStart: '11:00', pausedUntil: later });
		expect(getHey(db, now).pausedUntil).toEqual(later);

		saveSettings(db, { pausedUntil: null });
		expect(getHey(db, now).pausedUntil).toEqual(new Date(2026, 11, 15, 13));
	});
});
