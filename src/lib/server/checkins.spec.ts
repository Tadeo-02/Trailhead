import { beforeEach, describe, expect, it } from 'vitest';
import { project, projectTool } from './db/schema';
import { createTestDb } from './db/test-db';
import {
	createQuestion,
	deleteAnswer,
	deleteQuestion,
	getAnswers,
	getDueCheckins,
	getQuestion,
	getQuestions,
	getRecentAnswers,
	saveAnswer,
	setPaused,
	updateQuestion
} from './checkins';
import type { Db } from './todos';

// 2026-12-07 is a Monday.
const MON = '2026-12-07';
const TUE = '2026-12-08';
const SAT = '2026-12-12';

describe('check-ins data layer', () => {
	let db: Db;
	let projectId: string;
	let otherProjectId: string;

	beforeEach(async () => {
		db = await createTestDb();
		projectId = db.insert(project).values({ name: 'Website' }).returning().get().id;
		otherProjectId = db.insert(project).values({ name: 'Garden' }).returning().get().id;
	});

	it('creates questions starting today and lists them in order', () => {
		createQuestion(db, projectId, { prompt: 'Today?', cadence: 'weekdays', weekday: 1 }, MON);
		createQuestion(db, projectId, { prompt: 'This week?', cadence: 'weekly', weekday: 5 }, MON);
		createQuestion(db, otherProjectId, { prompt: 'Elsewhere', cadence: 'daily', weekday: 1 }, MON);
		const qs = getQuestions(db, projectId, MON);
		expect(qs.map((q) => q.prompt)).toEqual(['Today?', 'This week?']);
		expect(qs[0]).toMatchObject({ startsOn: MON, dueOn: MON, nextOn: TUE, answerCount: 0 });
		expect(qs[1]).toMatchObject({ dueOn: null, nextOn: '2026-12-11' });
	});

	it('answers a day and stops being due; answering again replaces the answer', () => {
		const q = createQuestion(
			db,
			projectId,
			{ prompt: 'Today?', cadence: 'daily', weekday: 1 },
			MON
		);
		const first = saveAnswer(db, projectId, q.id, { askedOn: MON, body: 'Wrote copy' }, MON);
		expect(first.ok).toBe(true);
		expect(getQuestions(db, projectId, MON)[0]).toMatchObject({ dueOn: null, answerCount: 1 });
		expect(getQuestions(db, projectId, TUE)[0].dueOn).toBe(TUE);

		saveAnswer(db, projectId, q.id, { askedOn: MON, body: 'Wrote more copy' }, TUE);
		const answers = getAnswers(db, q.id);
		expect(answers).toHaveLength(1);
		expect(answers[0].body).toBe('Wrote more copy');
		expect(answers[0].updatedAt).not.toBeNull();
	});

	it('refuses answers for days the question was not asked, or other projects', () => {
		const q = createQuestion(
			db,
			projectId,
			{ prompt: 'Week?', cadence: 'weekly', weekday: 1 },
			MON
		);
		expect(saveAnswer(db, projectId, q.id, { askedOn: TUE, body: 'x' }, TUE)).toEqual({
			ok: false,
			reason: 'not-asked'
		});
		expect(saveAnswer(db, projectId, q.id, { askedOn: '2026-12-14', body: 'x' }, TUE)).toEqual({
			ok: false,
			reason: 'not-asked'
		});
		expect(saveAnswer(db, otherProjectId, q.id, { askedOn: MON, body: 'x' }, MON)).toEqual({
			ok: false,
			reason: 'not-found'
		});
	});

	it('restarts the schedule when it changes, and keeps it when only the wording changes', () => {
		const q = createQuestion(
			db,
			projectId,
			{ prompt: 'Week?', cadence: 'weekly', weekday: 1 },
			MON
		);
		updateQuestion(
			db,
			projectId,
			q.id,
			{ prompt: 'This week?', cadence: 'weekly', weekday: 1 },
			TUE
		);
		expect(getQuestion(db, projectId, q.id)).toMatchObject({ prompt: 'This week?', startsOn: MON });
		updateQuestion(
			db,
			projectId,
			q.id,
			{ prompt: 'This week?', cadence: 'daily', weekday: 1 },
			TUE
		);
		expect(getQuestion(db, projectId, q.id)?.startsOn).toBe(TUE);
	});

	it('is never due while paused, and resuming starts over from today', () => {
		const q = createQuestion(
			db,
			projectId,
			{ prompt: 'Today?', cadence: 'weekdays', weekday: 1 },
			MON
		);
		setPaused(db, projectId, q.id, true, MON);
		expect(getQuestions(db, projectId, TUE)[0]).toMatchObject({ dueOn: null, nextOn: null });
		expect(getDueCheckins(db, TUE)).toEqual([]);
		setPaused(db, projectId, q.id, false, SAT);
		expect(getQuestions(db, projectId, SAT)[0]).toMatchObject({
			dueOn: null,
			nextOn: '2026-12-14'
		});
	});

	it('lists due check-ins on Home, skipping answered ones and switched-off projects', () => {
		const a = createQuestion(
			db,
			projectId,
			{ prompt: 'Today?', cadence: 'daily', weekday: 1 },
			MON
		);
		createQuestion(db, projectId, { prompt: 'Week?', cadence: 'weekly', weekday: 1 }, MON);
		createQuestion(db, otherProjectId, { prompt: 'Garden?', cadence: 'daily', weekday: 1 }, MON);

		expect(getDueCheckins(db, TUE).map((d) => [d.prompt, d.dueOn])).toEqual([
			['Week?', MON],
			['Garden?', TUE],
			['Today?', TUE]
		]);

		saveAnswer(db, projectId, a.id, { askedOn: TUE, body: 'ok' }, TUE);
		db.insert(projectTool)
			.values({ projectId: otherProjectId, tool: 'checkins', enabled: false })
			.run();
		expect(getDueCheckins(db, TUE).map((d) => d.prompt)).toEqual(['Week?']);
	});

	it('shows recent answers across questions and deletes answers and questions', () => {
		const a = createQuestion(
			db,
			projectId,
			{ prompt: 'Today?', cadence: 'daily', weekday: 1 },
			MON
		);
		const b = createQuestion(
			db,
			projectId,
			{ prompt: 'Week?', cadence: 'weekly', weekday: 1 },
			MON
		);
		saveAnswer(db, projectId, a.id, { askedOn: MON, body: 'one' }, MON);
		const two = saveAnswer(db, projectId, a.id, { askedOn: TUE, body: 'two' }, TUE);
		saveAnswer(db, projectId, b.id, { askedOn: MON, body: 'week' }, TUE);
		expect(getRecentAnswers(db, projectId).map((r) => [r.prompt, r.body])).toEqual([
			['Today?', 'two'],
			['Today?', 'one'],
			['Week?', 'week']
		]);

		expect(two.ok && deleteAnswer(db, otherProjectId, a.id, two.answer.id)).toBe(false);
		expect(two.ok && deleteAnswer(db, projectId, a.id, two.answer.id)).toBe(true);
		expect(getAnswers(db, a.id).map((x) => x.body)).toEqual(['one']);

		expect(deleteQuestion(db, otherProjectId, a.id)).toBe(false);
		expect(deleteQuestion(db, projectId, a.id)).toBe(true);
		expect(getAnswers(db, a.id)).toEqual([]);
	});
});
