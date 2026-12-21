import { and, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './db/schema';
import { project, projectTool } from './db/schema';
import {
	TOOLS,
	TOOL_KEYS,
	getTool,
	mergeToolOrder,
	moveTool,
	orderTools,
	type Tool,
	type ToolKey
} from '../tools';
import type { HillPlacement } from '../hill';
import { isIsoDate } from '../todos';

type DB = BetterSQLite3Database<typeof schema>;

export type Project = typeof project.$inferSelect;
export type ProjectTool = Tool & { enabled: boolean };
export type ProjectWithTools = Project & { tools: ProjectTool[] };

export interface ProjectInput {
	name: string;
	description: string | null;
	/** YYYY-MM-DD; leave out to keep (or default to) no date. */
	startsOn?: string | null;
	/** Inclusive YYYY-MM-DD; needs startsOn. */
	endsOn?: string | null;
}

type ProjectErrors = { name?: string; description?: string; startsOn?: string; endsOn?: string };

export const NAME_MAX = 100;
export const DESCRIPTION_MAX = 500;

export type ProjectFormResult =
	{ ok: true; data: ProjectInput } | { ok: false; errors: ProjectErrors; values: ProjectInput };

/** A trimmed text field from a form; files and missing fields read as ''. */
export function formText(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

/** Read and validate the name, description and date fields of a project form. */
export function parseProjectForm(form: FormData): ProjectFormResult {
	const name = formText(form, 'name');
	const description = formText(form, 'description') || null;
	const startsOn = formText(form, 'startsOn') || null;
	const endsOn = formText(form, 'endsOn') || null;
	const errors: ProjectErrors = {};

	if (!name) errors.name = 'Give the project a name.';
	else if (name.length > NAME_MAX) errors.name = `Keep the name under ${NAME_MAX} characters.`;
	if (description && description.length > DESCRIPTION_MAX)
		errors.description = `Keep the description under ${DESCRIPTION_MAX} characters.`;
	if (startsOn && !isIsoDate(startsOn)) errors.startsOn = 'Pick a real date.';
	if (endsOn && !isIsoDate(endsOn)) errors.endsOn = 'Pick a real date.';
	else if (endsOn && !startsOn) errors.endsOn = 'Add a start date too.';
	else if (endsOn && startsOn && !errors.startsOn && endsOn < startsOn)
		errors.endsOn = "The end can't come before the start.";

	const values = { name, description, startsOn, endsOn };
	if (Object.keys(errors).length) return { ok: false, errors, values };
	return { ok: true, data: values };
}

/** Read the checked tool boxes (`name="tools"`) of a form, ignoring unknown keys. */
export function parseToolsForm(form: FormData): ToolKey[] {
	const picked = new Set(form.getAll('tools').map(String));
	return TOOL_KEYS.filter((key) => picked.has(key));
}

/** The new tile order sent by drag and drop (`name="order"`, one entry per tile). */
export function parseOrderForm(form: FormData): string[] {
	return form.getAll('order').map(String);
}

/** A move button's `move=<tool>:earlier|later` value, or null when it's malformed. */
export function parseMoveForm(form: FormData): { key: string; by: -1 | 1 } | null {
	const [key, dir] = formText(form, 'move').split(':');
	if (!key || (dir !== 'earlier' && dir !== 'later')) return null;
	return { key, by: dir === 'earlier' ? -1 : 1 };
}

export function createProjectStore(db: DB) {
	function toolRows(projectId: string, enabled: readonly ToolKey[]) {
		return TOOLS.map((t) => ({ projectId, tool: t.key, enabled: enabled.includes(t.key) }));
	}

	function getProject(id: string): ProjectWithTools | undefined {
		const row = db.select().from(project).where(eq(project.id, id)).get();
		if (!row) return undefined;
		const rows = db.select().from(projectTool).where(eq(projectTool.projectId, id)).all();
		const enabled = new Map(rows.map((r) => [r.tool, r.enabled]));
		const positions = new Map(rows.map((r) => [r.tool as ToolKey, r.position]));
		// A tool with no saved row (e.g. one added to the catalog later) counts as on.
		const tools = orderTools(positions).map((key) => ({
			...getTool(key),
			enabled: enabled.get(key) ?? true
		}));
		return { ...row, tools };
	}

	const store = {
		/** Pinned projects first (by name), then the rest, newest first. */
		listProjects(): Project[] {
			return db
				.select()
				.from(project)
				.all()
				.sort((a, b) => {
					if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
					if (a.pinned) return a.name.localeCompare(b.name);
					return b.createdAt.getTime() - a.createdAt.getTime() || a.name.localeCompare(b.name);
				});
		},

		getProject,

		createProject(input: ProjectInput, tools: readonly ToolKey[] = TOOL_KEYS): Project {
			return db.transaction((tx) => {
				const created = tx.insert(project).values(input).returning().get();
				tx.insert(projectTool).values(toolRows(created.id, tools)).run();
				return created;
			});
		},

		updateProject(id: string, input: ProjectInput): boolean {
			return db.update(project).set(input).where(eq(project.id, id)).run().changes > 0;
		},

		setPinned(id: string, pinned: boolean): boolean {
			return db.update(project).set({ pinned }).where(eq(project.id, id)).run().changes > 0;
		},

		/** Put the hill chart above the tools, below them, or hide it. */
		setHillPlacement(id: string, hillPlacement: HillPlacement): boolean {
			return db.update(project).set({ hillPlacement }).where(eq(project.id, id)).run().changes > 0;
		},

		setTools(id: string, tools: readonly ToolKey[]): void {
			db.transaction((tx) => {
				for (const row of toolRows(id, tools)) {
					tx.insert(projectTool)
						.values(row)
						.onConflictDoUpdate({
							target: [projectTool.projectId, projectTool.tool],
							set: { enabled: row.enabled }
						})
						.run();
				}
			});
		},

		/**
		 * Save the order tools show in. `visible` is the tools on the project page
		 * (the switched-on ones) in their new order; switched-off tools keep their slots.
		 */
		setToolOrder(id: string, visible: readonly string[]): void {
			const current = getProject(id);
			if (!current) return;
			const order = mergeToolOrder(
				current.tools.map((t) => t.key),
				visible
			);
			const enabled = new Map(current.tools.map((t) => [t.key, t.enabled]));
			db.transaction((tx) => {
				order.forEach((tool, position) => {
					tx.insert(projectTool)
						.values({ projectId: id, tool, enabled: enabled.get(tool) ?? true, position })
						.onConflictDoUpdate({
							target: [projectTool.projectId, projectTool.tool],
							set: { position }
						})
						.run();
				});
			});
		},

		/** Shift one switched-on tool a slot earlier (-1) or later (1) on the project page. */
		moveTool(id: string, key: string, by: -1 | 1): void {
			const current = getProject(id);
			if (!current) return;
			const shown = current.tools.filter((t) => t.enabled).map((t) => t.key as string);
			store.setToolOrder(id, moveTool(shown, key, by));
		},

		isToolEnabled(id: string, tool: ToolKey): boolean {
			const row = db
				.select({ enabled: projectTool.enabled })
				.from(projectTool)
				.where(and(eq(projectTool.projectId, id), eq(projectTool.tool, tool)))
				.get();
			return row?.enabled ?? true;
		},

		deleteProject(id: string): boolean {
			return db.delete(project).where(eq(project.id, id)).run().changes > 0;
		}
	};
	return store;
}

export type ProjectStore = ReturnType<typeof createProjectStore>;
