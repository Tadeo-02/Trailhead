/** The tools a project can switch on or off, in their default order on the project page. */
export const TOOLS = [
	{ key: 'todos', name: 'To-dos', blurb: 'Task lists with due dates and notes.' },
	{
		key: 'messages',
		name: 'Message Board',
		blurb: 'Announcements, pitches and longer discussions.'
	},
	{ key: 'chat', name: 'Chat', blurb: 'Quick questions and casual back-and-forth.' },
	{ key: 'docs', name: 'Docs & Files', blurb: 'Write docs, upload files and link external ones.' },
	{ key: 'schedule', name: 'Schedule', blurb: 'Milestones, deadlines and events.' },
	{ key: 'checkins', name: 'Check-ins', blurb: 'Recurring questions that collect status updates.' },
	{ key: 'cards', name: 'Card Table', blurb: 'A kanban board with a "Not now" triage column.' },
	{
		key: 'history',
		name: 'Version history',
		blurb: "The repo's pull requests and commits, in plain words."
	}
] as const;

export type ToolKey = (typeof TOOLS)[number]['key'];
export type Tool = (typeof TOOLS)[number];

export const TOOL_KEYS: readonly ToolKey[] = TOOLS.map((t) => t.key);

export function isToolKey(value: string): value is ToolKey {
	return (TOOL_KEYS as readonly string[]).includes(value);
}

export function getTool(key: ToolKey): Tool {
	return TOOLS.find((t) => t.key === key)!;
}

/**
 * Every tool key in the order a project saved, with tools it never placed
 * (no saved position, or added to the catalog later) after them in catalog order.
 */
export function orderTools(saved: ReadonlyMap<ToolKey, number | null>): ToolKey[] {
	const rank = (key: ToolKey) => saved.get(key) ?? Number.MAX_SAFE_INTEGER;
	return TOOL_KEYS.map((key, i) => ({ key, i }))
		.sort((a, b) => rank(a.key) - rank(b.key) || a.i - b.i)
		.map((t) => t.key);
}

/**
 * Put `visible` (the tools shown on the page, in their new order) back into the
 * full order, in the slots they held there, so hidden tools keep their place.
 * Keys `visible` leaves out keep their slot; unknown or repeated keys are ignored.
 */
export function mergeToolOrder(full: readonly ToolKey[], visible: readonly string[]): ToolKey[] {
	const seen = new Set<ToolKey>();
	const picked = visible.filter((k): k is ToolKey => {
		if (!isToolKey(k) || seen.has(k) || !full.includes(k)) return false;
		seen.add(k);
		return true;
	});
	const queue = [...picked];
	return full.map((key) => (seen.has(key) ? queue.shift()! : key));
}

/** Swap `key` with its neighbor in `order` (-1 = earlier, 1 = later). Out of range is a no-op. */
export function moveTool<K extends string>(order: readonly K[], key: K, by: -1 | 1): K[] {
	const next = [...order];
	const from = next.indexOf(key);
	const to = from + by;
	if (from < 0 || to < 0 || to >= next.length) return next;
	[next[from], next[to]] = [next[to], next[from]];
	return next;
}
