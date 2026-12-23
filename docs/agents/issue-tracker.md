# Issue tracker

Issues, specs and tickets for this repo are cards on the Card Table of the Trailhead project "Trailhead", reached
through the `trailhead` MCP tools. There is no separate issues tool and GitHub Issues is not used
([decision 0009](../decisions/0009-card-table-is-the-issue-tracker.md)).

How to read, comment, label and link cards is in "Cards as issues" in [AGENTS.md](../../AGENTS.md#cards-as-issues);
the working agreement under it says when to move cards. The rules themselves are in
[product/cards.md](../product/cards.md). In short:

- Read `get_project_overview` before changing anything.
- Read one ticket with `get_card`, by its story id (`T-01`). Tickets keep a `storyId` by convention.
- When you start a card, move it to "In progress". Move it to Done only when its work is merged or verified.
- Use `comment_on_card` for progress and decisions instead of rewriting `notes`, which `update_card` replaces
  whole. Comments show as the owner's, so agents sign theirs.
- New bugs or ideas go to Triage.
