# Standards

## Must always hold

- Trailhead is single-user and runs on the owner's own computer. No accounts, roles, assignees or sharing,
  unless the owner decides otherwise ([decision 0001](decisions/0001-single-user-local-app.md)).
- The web app and the MCP server share one validation layer and one data layer. Never write a second copy of a
  rule for one of them ([decision 0002](decisions/0002-one-data-layer-for-web-and-mcp.md)).
- The MCP server has no delete tools. Agents create and update; only the person deletes, in the app
  ([decision 0003](decisions/0003-no-delete-tools-for-agents.md)).
- A schema change must not lose data on `db:push`. See "Schema changes" below.
- Dates are `YYYY-MM-DD` text in local time, times `HH:MM` 24-hour, with no time zone
  ([decision 0005](decisions/0005-dates-as-local-text.md)).
- Rendered Markdown is safe: raw HTML shows as text and only http(s), mail and relative links work. Uploaded
  files that could run script (HTML, SVG…) download instead of opening.
- UI follows `DESIGN.md`: tokens from `src/app.css`, no raw hex values, no drop shadows, nothing animates on its
  own. On-screen text is English, sentence case.

## Code

- Stack: SvelteKit (Svelte 5, TypeScript) with `adapter-node`, SQLite through Drizzle and `better-sqlite3`,
  Vitest. Node 22 (`.nvmrc`).
- Each feature has three layers:
  1. tables in `src/lib/server/db/schema.ts`, hanging off `project` with `onDelete: 'cascade'`;
  2. pure validation and helpers in `src/lib/<feature>.ts` (no database), e.g. `parseTodoForm(form)` returning
     `{ ok: true, data }` or `{ ok: false, errors }` with messages that say what to do;
  3. data access in `src/lib/server/<feature>.ts`. Every function takes the database as its first argument, so
     tests pass an in-memory one (`src/lib/server/db/test-db.ts`).
- Routes (`src/routes/`) and the MCP server (`src/mcp/server.ts`) only glue layers 2 and 3 together. Forms are
  plain `<form method="POST">` that work without JavaScript; `use:enhance` is an upgrade.
- Every data function checks that the row belongs to the project it was asked about.
- A write that touches several rows (reordering, moving cards, deleting a column) runs in one transaction.
- Import shared code as `#lib/<path>.ts`, with the extension. Links use `resolve()` from `$app/paths`.
- New behaviour or a new rule = a test that proves it, in the same change (`*.spec.ts` next to the file).

## A new app feature

Done means all of these, in the same change:

- schema, validation, data layer and tests as above;
- its routes, and a row in the README's route table;
- a tool in `src/mcp/server.ts`, a line in `src/mcp/overview.ts` if it matters at a glance, a test in
  `src/mcp/server.spec.ts`, and a row in the tools table in `AGENTS.md` (see [product/mcp.md](product/mcp.md));
- a Hey! provider if it has something that wants attention (see [product/hey.md](product/hey.md));
- a new catalog tool also gets a sketch in `ToolSketch.svelte` and its notes in `DESIGN.md`;
- a page in `docs/product/` with its rules, marked built.

## Schema changes

- There are no migration files. `npm run db:push` makes the database match `schema.ts`, and the desktop app's
  `npm run update` runs the same push on the owner's real data ([decision 0004](decisions/0004-schema-by-push.md)).
- So schema changes are additive: new tables, or new columns that are nullable or have a default.
- Renaming or dropping a column or table, or making a column required, loses data. It needs the owner's OK and a
  plan for the existing rows first.
- Say "needs `npm run db:push`" in the PR description when the schema changed.

## Desktop

- The launcher is plain Node in `desktop/`. The window is a Tauri 2 (Rust) program in `desktop/shell`.
- After changing Rust code, in `desktop/shell`: `cargo fmt`, `cargo clippy --all-targets -- -D warnings`,
  `cargo test`.
- Setup steps live in the README for Arch Linux and for Windows (PowerShell). Change both together.

## Before pushing

Run all of these and fix what fails (CI runs the same, plus SonarQube Cloud):

```sh
npm run lint && npm run check && npm test && npm run build
```

`npm run build` needs `DATABASE_URL` set (e.g. `DATABASE_URL=local.db`).

## Git and GitHub

- Commits and PR titles use Conventional Commits: `feat(scope): …`, `fix: …`, `docs: …`, `chore: …`,
  `refactor: …`, `test: …`, `ci: …`. Version history reads them, so the type matters.
- Branch names are plain and short (`story-map`, `fix-tool-drag-order`). Never "claude" in a branch name.
- No `Co-Authored-By: Claude`, `Claude-Session:` or "Generated with Claude Code" in commits, PR titles or PR
  bodies. Check for them and strip them before pushing, also from commits made in other sessions.
- Push only when the owner says so. The owner opens PRs himself (from his own `gh`, or a prefilled compare link),
  never through the Claude GitHub App.

## Talking to the owner

Short, plain sentences. The owner didn't write this code and is learning it: say why a change is made, and name
the files it touches. Give shell commands that work in fish, or say when one needs bash.
