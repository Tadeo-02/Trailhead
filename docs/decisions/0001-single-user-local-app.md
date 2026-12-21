# 0001: Single-user app on the owner's computer, with SQLite

Status: accepted, 2026-12-13.

## Context

Trailhead is a personal, Basecamp-style manager for the owner's software projects, worked on together with AI
agents. Nobody else uses it.

## Decision

- One person, no accounts, no login, no assignees or roles.
- It runs locally: a SvelteKit server (`adapter-node`) on the owner's computer, with one SQLite file through
  Drizzle and `better-sqlite3`.
- It manages software projects only, for now.

## Consequences

- No permission checks between users. Everything shows as written by the owner, agents included, so agents sign
  longer posts.
- Local-only features (like the iCal feed) have no token yet. Putting Trailhead on a network would need auth first.
- Going multi-user would be a new decision and touches almost every table.
