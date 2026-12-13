/** The tools a project can switch on or off, in the order they show on the project page. */
export const TOOLS = [
	{ key: 'todos', name: 'To-dos', blurb: 'Task lists with assignees, due dates and notes.' },
	{
		key: 'messages',
		name: 'Message Board',
		blurb: 'Announcements, pitches and longer discussions.'
	},
	{ key: 'chat', name: 'Chat', blurb: 'Quick questions and casual back-and-forth.' },
	{ key: 'docs', name: 'Docs & Files', blurb: 'Write docs, upload files and link external ones.' },
	{ key: 'schedule', name: 'Schedule', blurb: 'Milestones, deadlines and events.' },
	{ key: 'checkins', name: 'Check-ins', blurb: 'Recurring questions that collect status updates.' },
	{ key: 'cards', name: 'Card Table', blurb: 'A kanban board with a "Not now" triage column.' }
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
