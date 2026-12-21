# 0004: The schema is applied with `drizzle-kit push`

Status: accepted, 2026-12-13.

## Context

One person, one SQLite file, and features added often. Migration files add work for little gain.

## Decision

`src/lib/server/db/schema.ts` is the source of truth. `npm run db:push` makes the database match it. The desktop
app's `npm run update` backs the database up, then pushes the schema without prompting (`desktop/drizzle.config.ts`,
strict off). If the push would lose data, it asks first when run in a terminal (through the interactive
`npm run db:push`) and stops when run from the tray.

## Consequences

- Schema changes are additive: new tables, nullable or defaulted columns.
- Renames, drops and new required columns lose data on push. They need the owner's OK and a plan for the
  existing rows, or a switch to real migrations (a new decision).
- Tests build their in-memory database from the same schema.
