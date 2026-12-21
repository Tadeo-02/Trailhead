# To-dos and hill charts

All rules on this page are built unless marked **not built yet**.

## To-dos

- To-dos live in lists. A list has a name and a description; a to-do has a title, notes and an optional due date.
- There are no assignees: Trailhead is single-user ([decision 0001](../decisions/0001-single-user-local-app.md)).
- A due date is "soon" when it falls within the next 7 days.
- Deleting a list deletes its to-dos. Agents can't delete either.
- Agents complete a to-do only when its work is merged or verified (see `AGENTS.md`).

## Hill charts

- A list can be put on the project's hill. Its position runs 0–100: 0–50 is figuring it out (uphill), 50–100 is
  making it happen (downhill), 50 is the top. Positions are whole numbers, clamped to 0–100.
- Every move is kept in the hill's history. Moves of the same list less than 2 minutes apart merge into one
  entry; a merged move that ends where it started cancels out.
- Taking a list off the hill keeps its history.
