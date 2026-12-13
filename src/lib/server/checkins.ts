import { and, asc, count, desc, eq, gte, max, sql } from 'drizzle-orm';
import {
	checkinAnswer,
	checkinQuestion,
	project,
	projectTool,
	type CheckinAnswer,
	type CheckinQuestion
} from './db/schema';
import type { Db } from './todos';
import { isAskedOn, latestAsked, nextAsked, type QuestionInput } from '#lib/checkins.ts';
import { addDays } from '#lib/todos.ts';

export interface QuestionSummary extends CheckinQuestion {
	answerCount: number;
	lastAnsweredOn: string | null;
	/** The latest day it was asked and still has no answer, or null if nothing is waiting. */
	dueOn: string | null;
	/** The next day it will be asked (after today), or null while paused. */
	nextOn: string | null;
}

/** Whether the latest day a question was asked still waits for an answer. */
function pending(db: Db, question: CheckinQuestion, today: string): string | null {
	if (question.paused) return null;
	const latest = latestAsked(question, today);
	if (!latest) return null;
	const answered = db
		.select({ id: checkinAnswer.id })
		.from(checkinAnswer)
		.where(and(eq(checkinAnswer.questionId, question.id), eq(checkinAnswer.askedOn, latest)))
		.get();
	return answered ? null : latest;
}

function questionWhere(projectId: string, questionId: string) {
	return and(eq(checkinQuestion.id, questionId), eq(checkinQuestion.projectId, projectId));
}

// ---- Questions ----

/** A project's questions in the order they were added, with what's due and what's next. */
export function getQuestions(db: Db, projectId: string, today: string): QuestionSummary[] {
	const answers = db
		.select({
			questionId: checkinAnswer.questionId,
			total: count().as('total'),
			latest: max(checkinAnswer.askedOn).as('latest')
		})
		.from(checkinAnswer)
		.groupBy(checkinAnswer.questionId)
		.as('answers');

	return db
		.select({ question: checkinQuestion, total: answers.total, latest: answers.latest })
		.from(checkinQuestion)
		.leftJoin(answers, eq(answers.questionId, checkinQuestion.id))
		.where(eq(checkinQuestion.projectId, projectId))
		.orderBy(asc(checkinQuestion.position), asc(checkinQuestion.createdAt))
		.all()
		.map(({ question, total, latest }) => ({
			...question,
			answerCount: total ?? 0,
			lastAnsweredOn: latest ?? null,
			dueOn: pending(db, question, today),
			nextOn: question.paused ? null : nextAsked(question, today)
		}));
}

export function getQuestion(
	db: Db,
	projectId: string,
	questionId: string
): CheckinQuestion | undefined {
	return db.select().from(checkinQuestion).where(questionWhere(projectId, questionId)).get();
}

/** Add a question. It's first asked today, if today is one of its days. */
export function createQuestion(
	db: Db,
	projectId: string,
	input: QuestionInput,
	today: string
): CheckinQuestion {
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(${max(checkinQuestion.position)}, -1) + 1` })
		.from(checkinQuestion)
		.where(eq(checkinQuestion.projectId, projectId))
		.all();
	return db
		.insert(checkinQuestion)
		.values({ projectId, ...input, startsOn: today, position: next })
		.returning()
		.get();
}

/**
 * Change a question. A new schedule starts over from today, so it isn't due for days that
 * passed under the old one.
 */
export function updateQuestion(
	db: Db,
	projectId: string,
	questionId: string,
	input: QuestionInput,
	today: string
): boolean {
	const current = getQuestion(db, projectId, questionId);
	if (!current) return false;
	const rescheduled = current.cadence !== input.cadence || current.weekday !== input.weekday;
	db.update(checkinQuestion)
		.set({ ...input, startsOn: rescheduled ? today : current.startsOn })
		.where(questionWhere(projectId, questionId))
		.run();
	return true;
}

/** Pause or resume. Resuming starts over from today, so missed days don't pile up. */
export function setPaused(
	db: Db,
	projectId: string,
	questionId: string,
	paused: boolean,
	today: string
): boolean {
	const result = db
		.update(checkinQuestion)
		.set(paused ? { paused } : { paused, startsOn: today })
		.where(questionWhere(projectId, questionId))
		.run();
	return result.changes > 0;
}

/** Delete a question and all its answers. */
export function deleteQuestion(db: Db, projectId: string, questionId: string): boolean {
	return db.delete(checkinQuestion).where(questionWhere(projectId, questionId)).run().changes > 0;
}

// ---- Answers ----

/** A question's answers, newest day first. */
export function getAnswers(db: Db, questionId: string): CheckinAnswer[] {
	return db
		.select()
		.from(checkinAnswer)
		.where(eq(checkinAnswer.questionId, questionId))
		.orderBy(desc(checkinAnswer.askedOn))
		.all();
}

export interface RecentAnswer extends CheckinAnswer {
	prompt: string;
}

/** The latest answers to any of a project's questions, newest day first. */
export function getRecentAnswers(db: Db, projectId: string, limit = 30): RecentAnswer[] {
	return db
		.select({ answer: checkinAnswer, prompt: checkinQuestion.prompt })
		.from(checkinAnswer)
		.innerJoin(checkinQuestion, eq(checkinAnswer.questionId, checkinQuestion.id))
		.where(eq(checkinQuestion.projectId, projectId))
		.orderBy(desc(checkinAnswer.askedOn), asc(checkinQuestion.position))
		.limit(limit)
		.all()
		.map(({ answer, prompt }) => ({ ...answer, prompt }));
}

export type SaveAnswerResult =
	{ ok: true; answer: CheckinAnswer } | { ok: false; reason: 'not-found' | 'not-asked' };

/**
 * Write the answer for a day the question was asked, replacing any answer already there.
 * Only days on the question's schedule, up to today, can be answered.
 */
export function saveAnswer(
	db: Db,
	projectId: string,
	questionId: string,
	{ askedOn, body }: { askedOn: string; body: string },
	today: string,
	now: Date = new Date()
): SaveAnswerResult {
	const question = getQuestion(db, projectId, questionId);
	if (!question) return { ok: false, reason: 'not-found' };
	const existing = db
		.select()
		.from(checkinAnswer)
		.where(and(eq(checkinAnswer.questionId, questionId), eq(checkinAnswer.askedOn, askedOn)))
		.get();
	if (existing) {
		const answer = db
			.update(checkinAnswer)
			.set({ body, updatedAt: now })
			.where(eq(checkinAnswer.id, existing.id))
			.returning()
			.get();
		return { ok: true, answer };
	}
	if (askedOn > today || !isAskedOn(question, askedOn)) return { ok: false, reason: 'not-asked' };
	const answer = db
		.insert(checkinAnswer)
		.values({ questionId, askedOn, body, createdAt: now })
		.returning()
		.get();
	return { ok: true, answer };
}

export function deleteAnswer(
	db: Db,
	projectId: string,
	questionId: string,
	answerId: string
): boolean {
	if (!getQuestion(db, projectId, questionId)) return false;
	const result = db
		.delete(checkinAnswer)
		.where(and(eq(checkinAnswer.id, answerId), eq(checkinAnswer.questionId, questionId)))
		.run();
	return result.changes > 0;
}

// ---- Home ----

export interface DueCheckin {
	questionId: string;
	prompt: string;
	dueOn: string;
	projectId: string;
	projectName: string;
}

/**
 * Every question still waiting for an answer for the latest day it was asked, across projects
 * where Check-ins is switched on. Oldest first; only the latest missed day of each counts.
 */
export function getDueCheckins(db: Db, today: string): DueCheckin[] {
	const rows = db
		.select({ question: checkinQuestion, projectName: project.name, pinned: project.pinned })
		.from(checkinQuestion)
		.innerJoin(project, eq(checkinQuestion.projectId, project.id))
		.where(
			and(
				eq(checkinQuestion.paused, false),
				sql`not exists (select 1 from ${projectTool} where ${projectTool.projectId} = ${project.id} and ${projectTool.tool} = 'checkins' and ${projectTool.enabled} = 0)`
			)
		)
		.orderBy(desc(project.pinned), asc(project.name), asc(checkinQuestion.position))
		.all();
	if (rows.length === 0) return [];

	// Every cadence repeats within two weeks, so older answers can't matter.
	const answered = new Set(
		db
			.select({ questionId: checkinAnswer.questionId, askedOn: checkinAnswer.askedOn })
			.from(checkinAnswer)
			.where(gte(checkinAnswer.askedOn, addDays(today, -14)))
			.all()
			.map((a) => `${a.questionId}|${a.askedOn}`)
	);

	const due: DueCheckin[] = [];
	for (const { question, projectName } of rows) {
		const latest = latestAsked(question, today);
		if (!latest || answered.has(`${question.id}|${latest}`)) continue;
		due.push({
			questionId: question.id,
			prompt: question.prompt,
			dueOn: latest,
			projectId: question.projectId,
			projectName
		});
	}
	// Stable sort keeps pinned projects first within a day.
	return due.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}
