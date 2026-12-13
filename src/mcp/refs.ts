// Helpers shared by the MCP tools: errors an agent can read, and lookups that accept
// either an id or a name, so an agent can say "Trailhead" or "Done" instead of a UUID.
import type { Db } from '#lib/server/todos.ts';
import { createProjectStore, type ProjectWithTools } from '#lib/server/project-store.ts';
import type { ToolKey } from '#lib/tools.ts';

/** A problem the agent caused and can fix: reported back as a tool error, not a crash. */
export class ToolError extends Error {}

export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

export function textResult(text: string): ToolResult {
	return { content: [{ type: 'text', text }] };
}

export function jsonResult(data: unknown): ToolResult {
	return textResult(JSON.stringify(data, null, 2));
}

/** Run a tool body, turning a ToolError into an error result the agent can act on. */
export function run(body: () => ToolResult | Promise<ToolResult>): Promise<ToolResult> {
	return Promise.resolve()
		.then(body)
		.catch((err: unknown) => {
			if (err instanceof ToolError) return { ...textResult(err.message), isError: true };
			throw err;
		});
}

/** Build a FormData so the MCP tools validate input with the same parsers as the app's forms. */
export function formOf(values: Record<string, string | number | null | undefined>): FormData {
	const form = new FormData();
	for (const [key, value] of Object.entries(values)) {
		if (value !== null && value !== undefined) form.set(key, String(value));
	}
	return form;
}

type Parsed<T> = { ok: true; data: T } | { ok: false; errors: Partial<Record<string, string>> };

/** The parsed data, or a ToolError listing every field problem. */
export function valid<T>(result: Parsed<T>): T {
	if (result.ok) return result.data;
	const problems = Object.entries(result.errors).map(([field, msg]) => `${field}: ${msg}`);
	throw new ToolError(`Invalid input. ${problems.join(' ')}`);
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Find one item by id, or by name (case-insensitive, exact first, then a unique partial match).
 * `what` names the kind of thing in error messages.
 */
export function pick<T>(
	items: readonly T[],
	ref: string,
	what: string,
	id: (item: T) => string,
	names: (item: T) => string[]
): T {
	const byId = items.find((item) => id(item) === ref);
	if (byId) return byId;
	const wanted = norm(ref);
	const exact = items.filter((item) => names(item).some((n) => norm(n) === wanted));
	if (exact.length === 1) return exact[0];
	const partial = items.filter((item) => names(item).some((n) => norm(n).includes(wanted)));
	if (exact.length === 0 && partial.length === 1) return partial[0];
	const options = items.map((item) => `"${names(item)[0]}" (${id(item)})`).join(', ');
	const problem = exact.length + partial.length > 1 ? 'matches more than one' : 'matches no';
	throw new ToolError(`"${ref}" ${problem} ${what}. Options: ${options || 'none yet'}.`);
}

/** Look up a project by id or name. */
export function findProject(db: Db, ref: string): ProjectWithTools {
	const store = createProjectStore(db);
	const found = pick(
		store.listProjects(),
		ref,
		'project',
		(p) => p.id,
		(p) => [p.name]
	);
	return store.getProject(found.id)!;
}

/** Refuse to touch a tool the person switched off for the project. */
export function requireTool(project: ProjectWithTools, key: ToolKey): void {
	const tool = project.tools.find((t) => t.key === key);
	if (tool && !tool.enabled) {
		throw new ToolError(
			`${tool.name} is switched off for "${project.name}". Turn it on in the project's settings first.`
		);
	}
}

export function enabledTools(project: ProjectWithTools): ToolKey[] {
	return project.tools.filter((t) => t.enabled).map((t) => t.key);
}
