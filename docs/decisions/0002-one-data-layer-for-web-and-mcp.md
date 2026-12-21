# 0002: The web app and the MCP server share one data layer

Status: accepted, 2026-12-13.

## Context

The owner works in Trailhead through the web app, and agents work in it through the MCP server. If they had their
own rules, they would drift apart.

## Decision

Validation lives once in `src/lib/<feature>.ts` (pure, no database) and data access once in
`src/lib/server/<feature>.ts`. Routes and `src/mcp/server.ts` both call them. MCP tools turn their arguments into
`FormData` (`formOf`) so the same `parse*Form` functions check them.

## Consequences

- An agent adding a card goes through exactly the checks the "Add card" form does.
- A rule fixed in one place is fixed for both. A rule written in a route or a tool handler only is a bug.
