# Decisions

Short records of the big choices behind Trailhead, and why. Before changing one of these, read it and ask the
owner. A change of mind gets a new record that replaces the old one (mark the old one "Replaced by NNNN"); records
are never rewritten.

Records 0001–0008 were written on 2026-12-21 from choices made while building the app.

| #                                                  | Decision                                             |
| -------------------------------------------------- | ---------------------------------------------------- |
| [0001](0001-single-user-local-app.md)              | Single-user app on the owner's computer, with SQLite |
| [0002](0002-one-data-layer-for-web-and-mcp.md)     | The web app and the MCP server share one data layer  |
| [0003](0003-no-delete-tools-for-agents.md)         | Agents can't delete                                  |
| [0004](0004-schema-by-push.md)                     | The schema is applied with `drizzle-kit push`        |
| [0005](0005-dates-as-local-text.md)                | Dates are `YYYY-MM-DD` text in local time            |
| [0006](0006-desktop-node-host-and-tauri-window.md) | Desktop app: a Node host plus a small Tauri window   |
| [0007](0007-version-history-from-github.md)        | Version history comes from GitHub, read by rules     |
| [0008](0008-hey-built-on-the-fly.md)               | Hey! is computed on the fly, not stored              |
| [0009](0009-card-table-is-the-issue-tracker.md)    | The Card Table is the issue tracker                  |

New record: next number, a short kebab-case name, and the same four parts (Status, Context, Decision,
Consequences).
