# Working with Trailhead as an AI agent

Trailhead is a personal project manager for software projects. It ships an
[MCP](https://modelcontextprotocol.io) server so coding agents (Claude Code,
Codex, Cursor, any MCP client) can read a project and work in it: pick up cards
and to-dos, post progress, and keep project docs current, without going through
the web UI.

This file has two parts: how agents use Trailhead through the MCP server, and
how to work on the Trailhead codebase itself.

## The MCP server

The server runs locally over stdio and talks straight to the same SQLite
database as the web app (`DATABASE_URL` in `.env`), so changes show up in the
app on the next page load. Both can run at the same time.

### Set it up

You need a working Trailhead checkout first (see the README: `npm install`,
`.env`, `npm run db:push`). Then register the server with your agent, using the
absolute path to `src/mcp/start.js` in your checkout. Paths in `.env` are read
relative to the Trailhead folder, so the agent can start it from any project.

Claude Code, available in every project (Arch Linux):

```sh
claude mcp add --scope user trailhead -- node ~/Projects/Trailhead/src/mcp/start.js
```

Claude Code on Windows (PowerShell):

```powershell
claude mcp add --scope user trailhead -- node "$HOME\Projects\Trailhead\src\mcp\start.js"
```

Other clients take the same command in their JSON config (`.mcp.json`, Claude
Desktop, Cursor…):

```json
{
	"mcpServers": {
		"trailhead": {
			"command": "node",
			"args": ["/home/you/Projects/Trailhead/src/mcp/start.js"]
		}
	}
}
```

On Windows write the path with forward slashes or escaped backslashes, e.g.
`"C:/Users/you/Projects/Trailhead/src/mcp/start.js"`.

To check it by hand, `npm run mcp` starts the server in the terminal (it waits
for an MCP client on stdin; Ctrl+C to stop), and
`npx @modelcontextprotocol/inspector node src/mcp/start.js` opens a browser UI
to call each tool.

### Link a code repository to its Trailhead project

Put a short note in the repository's own `AGENTS.md` or `CLAUDE.md`, so the agent
knows which project to use:

```md
## Project management

This repo is tracked in Trailhead as the project "My App" (use the `trailhead`
MCP tools). Before starting, read `get_project_overview`. When you pick up a card,
move it to "In progress"; when done, move it to Done (or complete the to-do)
and comment on the related message or answer today's check-in with what changed.
```

### Tools

Tools that work in one project take `project` as an id or a name ("trailhead",
or any unique part of the name). Lists, card columns and message categories can
also be named.
Dates are `YYYY-MM-DD` in local time. Tools for something switched off in the
project's settings answer with an error saying so.

| Tool                   | What it does                                                          |
| ---------------------- | --------------------------------------------------------------------- |
| `list_projects`        | All projects, with dates and switched-on tools                        |
| `create_project`       | New project with a name, description and dates; every tool starts on  |
| `get_project_overview` | Markdown brief of one project, with ids: **read this first**          |
| `get_agenda`           | Overdue and upcoming to-dos plus waiting check-ins, across projects   |
| `list_todos`           | To-do lists with their to-dos and notes                               |
| `create_todo_list`     | New list (e.g. per feature or milestone)                              |
| `add_todo`             | New to-do in a list                                                   |
| `update_todo`          | Change title, notes or due date (`null` clears)                       |
| `complete_todo`        | Check off or reopen a to-do                                           |
| `move_on_hill`         | Set a list's hill chart position (0–50 figuring out, 50–100 doing it) |
| `get_card_table`       | Columns with cards, story fields, labels and links; filter by label   |
| `get_card`             | One card as an issue: column, labels, parent, blockers, comments      |
| `add_column`           | New column of your own (a workflow step or a story map activity)      |
| `update_column`        | Rename a column, or move one of your own columns                      |
| `add_card`             | New card in Triage (or a named column), with labels and links         |
| `update_card`          | Change any field, labels or links (`null` clears)                     |
| `move_card`            | Move a card to a column, e.g. "In progress" or "done"                 |
| `comment_on_card`      | Add a comment to a card (progress, a question, why it was closed)     |
| `list_messages`        | Message board posts and categories                                    |
| `read_message`         | A post with its comments                                              |
| `post_message`         | New post (Markdown), e.g. a status update or release notes            |
| `comment_on_message`   | Reply to a post                                                       |
| `list_docs`            | Folder tree and the items in one folder                               |
| `read_doc`             | A doc's Markdown, a link, or an uploaded text file's contents         |
| `create_doc`           | New Markdown doc (spec, ADR, runbook, changelog)                      |
| `update_doc`           | Replace a doc's title or body                                         |
| `get_schedule`         | Events, milestones and due to-dos in a date range                     |
| `add_schedule_entry`   | New event or milestone                                                |
| `list_checkins`        | Check-in questions, which are waiting, latest answers                 |
| `answer_checkin`       | Answer a check-in (defaults to the day that is waiting)               |
| `get_version_history`  | Merged PRs and commits in plain words, by release or week             |

There are deliberately **no delete tools**: an agent can't lose work. Deleting,
renaming projects and switching tools on or off stay in the app.

### Story maps on the Card Table

The Card Table can hold an agile story map instead of a to-do flow: one column
per activity (e.g. "Sign up", "Configure", "Play", "Finish", made with
`add_column`) and one card per user story under it, ordered by priority with
`move_card`. A story card has:

- `storyId`, a short id shown before the title (`HU-01 · Start a game`); cards
  can be found by it, so `update_card` and `move_card` accept `"HU-01"`.
- `notes` with the story itself: "As a player, I want…, so that…".
- `acceptanceCriteria`, a list in order without labels; the app numbers them
  AC-1, AC-2…
- `status`, a short note on where the story stands, and `sideNote` for a
  caveat, a link or a question for later.

Stories are not ticked off: keep them in their activity column and update the
status note instead.

### Cards as issues

Cards double as an issue tracker for agent workflows (specs, tickets, triage):

- `get_card` reads one card by id or story id with everything around it:
  labels, parent and children, blockers and the cards it blocks, and comments.
- `comment_on_card` adds a comment. Use it for progress and decisions instead of
  rewriting `notes`, which `update_card` replaces whole.
- `labels` are free-form (`bug`, `needs-info`, `ready-for-agent`…), stored
  lowercase. `get_card_table` takes a `label` to show only those cards, so one
  board can hold a story map and triage at once.
- `parent` links a card to the card it is part of (a ticket to its spec).
  `blockedBy` lists the cards it waits for; a blocker is open until it is in
  Done, and a card with an open blocker shows `blocked: true`. Links stay in one
  project and can't loop.

### Working agreement for agents

- Read `get_project_overview` before changing anything, and use the ids it gives.
- Keep cards and to-dos honest: move a card when you start and when you finish;
  don't mark something done until it's merged or verified.
- Write progress where the person will look: a comment on the related message,
  a check-in answer, or the card's notes. Keep it short and link PRs or commits.
- New bugs or ideas you notice go to the card table's Triage, not straight into
  a working column.
- Everything shows as written by the person (Trailhead is single-user), so sign
  longer posts, e.g. "— Claude Code".

## Working on the Trailhead codebase

Read [CLAUDE.md](CLAUDE.md) and then [docs/index.md](docs/index.md), the wiki: product rules, coding standards,
the steps a new feature needs (MCP tool included) and the decisions behind the app. Its rules are strict. After
building anything, have the change reviewed against the wiki (Claude Code: the `reviewer` subagent in
`.claude/agents/`).
