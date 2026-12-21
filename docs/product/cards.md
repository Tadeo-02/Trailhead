# Card Table

All rules on this page are built unless marked **not built yet**.

## Columns

- Every board has three built-in columns: Triage, Done and Not now. They are created the first time the board
  loads, can be renamed, and can't be moved or deleted.
- Columns show left to right: Triage, the custom columns in order, Done, Not now.
- Custom columns can be added, renamed, moved among the custom columns, and deleted. Deleting one moves its cards
  to the bottom of Triage; cards are never lost with a column.
- New cards go to Triage unless a column is named. New bugs and ideas an agent notices go to Triage, not
  straight into a working column.

## Cards

- A card has a title, notes and an optional due date, and sits at a position in one column.
- Moving a card renumbers both columns in one transaction.

## Story maps

- A board can hold a story map instead of a to-do flow: one custom column per activity, one card per user story,
  ordered by priority.
- A story card adds: `storyId` (e.g. `HU-01`, shown before the title), `status` (one-line note), `sideNote`
  (caveat, link or question) and acceptance criteria.
- Acceptance criteria are stored one per line, without labels; the app numbers them AC-1, AC-2…
- Cards can be found by story id, so the MCP tools accept `"HU-01"` as the card.
- Story cards are not ticked off: they stay in their activity column and their `status` changes.
