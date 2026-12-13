# Trailhead

A personal, Basecamp-style project manager: projects with to-dos, a message board, chat, docs & files, a schedule, check-ins, a card table, hill charts and a lineup view.

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) (Svelte 5, TypeScript) with `adapter-node`
- SQLite via [Drizzle ORM](https://orm.drizzle.team) and `better-sqlite3`
- ESLint + Prettier, Vitest, `svelte-check`
- GitHub Actions CI (lint, type check, tests, build)

## Getting started

Trailhead needs Node 22 (see `.nvmrc`) and npm. `better-sqlite3` ships prebuilt binaries for common platforms; the build tools below are only needed if it has to compile from source.

### Arch Linux (Omarchy, CachyOS)

```sh
# Node 22 LTS from the official repos (plain `nodejs` tracks the newest release)
sudo pacman -S --needed nodejs-lts-jod npm
# or, on Omarchy, with mise: mise use -g node@22
# Only needed if better-sqlite3 has to compile from source:
sudo pacman -S --needed base-devel python

npm install
cp .env.example .env        # DATABASE_URL=local.db
npm run db:push             # create the SQLite schema
npm run dev -- --open
```

### Windows (PowerShell)

```powershell
# Node 22 via nvm-windows (open a new terminal after installing it)
winget install CoreyButler.NVMforWindows
nvm install 22
nvm use 22
# Only needed if better-sqlite3 has to compile from source:
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"

npm install
Copy-Item .env.example .env   # DATABASE_URL=local.db
npm run db:push               # create the SQLite schema
npm run dev -- --open
```

### After pulling

When a pull brings schema changes (new tables or columns), sync the database before starting the app:

```sh
npm install
npm run db:push
```

### Production build

To run the production build, `adapter-node` needs to know the public URL so form posts pass its CSRF check:

```sh
npm run build
DATABASE_URL=local.db ORIGIN=http://localhost:3000 BODY_SIZE_LIMIT=100M node build
```

On Windows (PowerShell):

```powershell
npm run build
$env:DATABASE_URL = "local.db"; $env:ORIGIN = "http://localhost:3000"; $env:BODY_SIZE_LIMIT = "100M"
node build
```

`BODY_SIZE_LIMIT` lets Docs & Files take uploads up to 100 MB (the server's default is 512 KB). Uploads are stored on disk in `UPLOADS_DIR` (default `./uploads`, git-ignored), one folder per project; back it up together with the database.

## AI agents (MCP server)

Trailhead includes a local [MCP](https://modelcontextprotocol.io) server, so coding agents such as Claude Code can list projects, read a project overview, pick up and move cards, check off to-dos, post messages and check-in answers, and keep docs current. It uses the same database as the app. Register it once with your agent, using the absolute path to your checkout:

```sh
# Arch Linux
claude mcp add --scope user trailhead -- node ~/Projects/Trailhead/src/mcp/start.js
```

```powershell
# Windows (PowerShell)
claude mcp add --scope user trailhead -- node "$HOME\Projects\Trailhead\src\mcp\start.js"
```

See [AGENTS.md](AGENTS.md) for other MCP clients, the full list of tools, and how to link a code repository to its Trailhead project.

## Scripts

| Command             | What it does                         |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Start the dev server                 |
| `npm run build`     | Production build (`node build` runs) |
| `npm run lint`      | Prettier check + ESLint              |
| `npm run format`    | Format everything with Prettier      |
| `npm run check`     | Svelte/TypeScript type check         |
| `npm test`          | Run unit tests once                  |
| `npm run db:push`   | Sync the schema to the database      |
| `npm run db:studio` | Browse the database                  |
| `npm run mcp`       | Start the MCP server on stdio        |

## Layout

- `src/lib/server/db/` — Drizzle client and schema
- `src/routes/` — pages and endpoints
- `src/lib/` — shared code (`*.spec.ts` files are unit tests)
- `src/lib/tools.ts` — the catalog of project tools (to-dos, message board, chat…)
- `src/lib/server/project-store.ts` — project queries; `projects.ts` binds them to the app database
- `src/mcp/` — the MCP server for AI agents (see `AGENTS.md`)

## Routes

| Path                      | Page                                        |
| ------------------------- | ------------------------------------------- |
| `/`                       | Home: pinned projects, then all projects    |
| `/lineup`                 | All projects on a 12-week timeline          |
| `/projects/new`           | Create a project and pick its tools         |
| `/projects/[id]`          | Project page with its switched-on tools     |
| `/projects/[id]/settings` | Rename, switch tools on/off, delete         |
| `/projects/[id]/[tool]`   | Placeholder until a tool gets its own route |
| `/projects/[id]/docs`     | Docs & Files: folders, docs, uploads, links |
