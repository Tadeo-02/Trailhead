# Trailhead

A personal, Basecamp-style project manager: projects with to-dos, a message board, chat, docs & files, a schedule, check-ins, a card table, hill charts and a lineup view.

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) (Svelte 5, TypeScript) with `adapter-node`
- SQLite via [Drizzle ORM](https://orm.drizzle.team) and `better-sqlite3`
- ESLint + Prettier, Vitest, `svelte-check`
- GitHub Actions CI (lint, type check, tests, build)

## Getting started (Fedora 43)

```sh
sudo dnf install nodejs22 nodejs22-npm   # or use nvm / fnm with .nvmrc
# Only needed if better-sqlite3 has to compile from source:
sudo dnf install gcc-c++ make python3

npm install
cp .env.example .env        # DATABASE_URL=local.db
npm run db:push             # create the SQLite schema
npm run dev -- --open
```

To run the production build, `adapter-node` needs to know the public URL so form posts pass its CSRF check:

```sh
npm run build
DATABASE_URL=local.db ORIGIN=http://localhost:3000 BODY_SIZE_LIMIT=100M node build
```

`BODY_SIZE_LIMIT` lets Docs & Files take uploads up to 100 MB (the server's default is 512 KB). Uploads are stored on disk in `UPLOADS_DIR` (default `./uploads`, git-ignored), one folder per project; back it up together with the database.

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

## Layout

- `src/lib/server/db/` — Drizzle client and schema
- `src/routes/` — pages and endpoints
- `src/lib/` — shared code (`*.spec.ts` files are unit tests)
- `src/lib/tools.ts` — the catalog of project tools (to-dos, message board, chat…)
- `src/lib/server/project-store.ts` — project queries; `projects.ts` binds them to the app database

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
