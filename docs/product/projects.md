# Projects, tools, Home and Lineup

All rules on this page are built unless marked **not built yet**.

## Projects

- A project has a name (required), a description, and optional start and end dates.
- An end date needs a start date, and can't come before it. No end date means the project is ongoing.
- The owner makes projects in the app, and agents can make them through the MCP server (`create_project`).
- Deleting a project deletes everything in it (cascade) and its uploaded files on disk. Only the app can do it,
  from the project's settings, never an agent.
- Home lists pinned projects first (by name), then the rest, newest first.
- Home also shows open to-dos that are overdue or due in the next 14 days, and check-ins waiting for an answer.

## Tools

- The catalog is `TOOLS` in `src/lib/tools.ts`: To-dos, Message Board, Chat, Docs & Files, Schedule, Check-ins,
  Card Table, Version history. Its order is the default order on a project page.
- Each project switches tools on or off in its settings. A tool with no saved row (added to the catalog later)
  counts as on.
- A switched-off tool keeps its data. Its pages and its MCP tools refuse to work until it is switched on again.
- The owner can reorder a project's tools ("Arrange tools", `?arrange`). Hidden tools keep their slot. Tools a
  project never placed come after the placed ones, in catalog order.
- Hill charts are not a catalog tool: they show on the project page when To-dos is on.
- In "Arrange tools" the hill chart can go above the tools (the default), below them, or be hidden. Hiding it
  only hides the chart on the project page: the lists keep their places and history, and the history page still
  works. A hidden hill chart shows as a placeholder in arrange mode, so it can be shown again.
- Chat: **not built yet**. It is in the catalog and shows a placeholder page.

## Lineup

- Shows projects on a 12-week window, weeks starting Sunday. Arrows move it 4 weeks.
- A row is a project running in the window, or one with Schedule milestones in it (also without dates). Dated
  projects outside the window and projects with no dates and nothing in view are listed apart.
- It opens on the week before this one, so recent work stays in view.
- Milestones show only for projects with Schedule switched on.
- "At once" marks the days when two or more projects run at the same time.
