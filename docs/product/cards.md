# Card Table

All rules on this page are built unless marked **not built yet**.

## Columns

- Every board has three built-in columns: Triage, Done and Not now. They are created the first time the board
  loads, can be renamed, and can't be moved or deleted.
- Columns keep one order in the data, and agents read them in it: Triage, the custom columns in order, Done, Not
  now. The board's layout (below) only changes how they are shown.
- Custom columns can be added, renamed, moved among the custom columns, and deleted. Deleting one moves its cards
  to the bottom of Triage; cards are never lost with a column.
- New cards go to Triage unless a column is named. New bugs and ideas an agent notices go to Triage, not
  straight into a working column.

## Board layout

- Triage runs across the top of the board. Its cards sit side by side and wrap onto more rows.
- An empty Triage shrinks to one line. A card can still be dropped on it.
- The custom columns sit below Triage, side by side. When they don't fit, that row scrolls sideways on its own;
  the rest of the board stays put.
- Done and Not now are narrow strips on the right, always in view however many columns there are. Done comes
  first, then Not now. Each strip shows its name and card count.
- A strip opens with a click to show its cards, and folds back with a click. Both start folded. A card can be
  dropped on a strip while it is folded; it goes to the bottom of that column.
- A card dropped in Triage lands where the drop line showed, and keeps that place after a reload.
- On a narrow window the sections stack: Triage, then the custom columns, then the strips. Nothing is cut off.

## Cards

- A card has a title, notes and an optional due date, and sits at a position in one column.
- Moving a card renumbers both columns in one transaction.
- A card can be opened on its own page, which shows everything below: comments, links and labels.

## Story maps

- A board can hold a story map instead of a to-do flow: one custom column per activity, one card per user story,
  ordered by priority.
- A story card adds: `storyId` (e.g. `HU-01`, shown before the title), `status` (one-line note), `sideNote`
  (caveat, link or question) and acceptance criteria.
- Acceptance criteria are stored one per line, without labels; the app numbers them AC-1, AC-2…
- Cards can be found by story id, so the MCP tools accept `"HU-01"` as the card.
- Story cards are not ticked off: they stay in their activity column and their `status` changes.

## Comments

- A card has comments, oldest first. A comment is Markdown and has a date. It shows as written by the owner
  (single user), so agents sign theirs.
- In the app a comment can be added, edited and deleted. Agents can only add them (`comment_on_card`).
- Deleting a card deletes its comments.
- Card comments don't feed Hey! (Message Board comments still do).

## Links

- A card can have one **parent** card (e.g. a ticket that is part of a spec). A card's children are the cards
  that name it as parent.
- A card can be **blocked by** any number of other cards.
- Linked cards are always in the same project. A card can't be its own parent or blocker, and links can't make a
  loop (A part of B part of A; A blocked by B blocked by A). Trying to answers with an error that says which.
- A blocker is open until its card is in Done. Not now still counts as open: the owner decides what a dropped
  blocker means. A card with an open blocker shows as **Blocked** on the board and on its page.
- Moving cards or deleting a column doesn't change links. Deleting a card removes its links; its children stay,
  without a parent.
- Story cards are never moved to Done, so a story used as a blocker stays open. On story maps, use links for
  parents, or remove a blocker by hand.

## Labels

- A card has any number of free-form labels (e.g. `bug`, `needs-info`, `ready-for-agent`). They are not set up
  anywhere first: typing one on a card makes it exist.
- A label is trimmed, lowercase, up to 40 characters, with no commas. A card has each label once.
- Labels show as chips on the card and its page. The board can be filtered by one label.
- Labels let one board hold a story map and triage together: the columns stay the activities, labels carry the
  triage state ([decision 0009](../decisions/0009-card-table-is-the-issue-tracker.md)).

## Card numbers (not built yet)

- Deferred. With online sync, two computers could give out the same `#12` between syncs. Tickets keep a
  `storyId` (`T-01`) by convention until this is settled.
