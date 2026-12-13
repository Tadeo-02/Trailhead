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
