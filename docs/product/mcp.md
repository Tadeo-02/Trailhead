# The MCP server

All rules on this page are built unless marked **not built yet**. How agents set it up and use it is in
`AGENTS.md`; this page is for changing it.

## Files

`src/mcp/server.ts` registers the tools, `overview.ts` builds the project brief, `refs.ts` finds things by id or
name and makes errors agents can read, `config.ts` finds `.env` and opens the database, `main.ts` serves stdio,
and `start.js` runs it through `tsx`.

## Rules

- It runs over stdio, started by `src/mcp/start.js` through `tsx`, with no build step. It opens the same SQLite
  database as the web app, with a busy timeout so both can write.
- stdout belongs to the protocol. Logs go to stderr.
- There are no delete tools, and a test checks that no tool name starts with `delete`
  ([decision 0003](../decisions/0003-no-delete-tools-for-agents.md)). Deleting, renaming projects and switching
  tools on or off stay in the app.
- `create_project` makes a new project from a name, and optionally a description and dates, with the same checks as
  the app's form. Every tool starts switched on.
- Tools that work in one project take `project` as an id or a name (case-insensitive, a unique part works). Lists,
  columns, categories and story ids can be named too. A name that matches nothing or several things answers with
  the options.
- A tool for something switched off in the project answers with an error saying so (`requireTool`).
- Tool inputs go through the same `parse*Form` validation as the web forms (via `formOf`), and the same data
  functions ([decision 0002](../decisions/0002-one-data-layer-for-web-and-mcp.md)).
- Errors an agent can fix come back as `isError` results with a plain message, never as a crash.
- Read-only tools are marked `READ`, the rest `WRITE` (never destructive).
- A tool's description is written for a model: what it does, when to use it, and what each field means
  (`.describe()` on every field).
- `get_project_overview` is the one "read this first" brief. A feature that matters at a glance gets a line there.
- `get_card` reads one card by id or story id: its fields, column, labels, parent, children, blockers (each with
  its column and whether it is open), the cards it blocks, and its comments. Agents use it instead of searching
  `get_card_table` for one card.
- `get_card_table` cards also carry `labels`, `parentId`, `blockedBy` (card ids) and `blocked` (true when a
  blocker is open). It takes an optional `label`: every column still shows, with only the cards that have it.
- `add_card` and `update_card` take `labels` (the whole set; `[]` clears), `parent` (a card id or story id;
  `null` clears) and `blockedBy` (the whole list of card ids or story ids; `[]` clears). Leaving one out keeps it.
- `comment_on_card` adds a comment to a card. There is no tool to edit or delete one.
- Every new or changed tool gets a test in `src/mcp/server.spec.ts` and its row in the table in `AGENTS.md`.
