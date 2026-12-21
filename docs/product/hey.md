# Hey!

All rules on this page are built unless marked **not built yet**.

- Nothing is stored per notification. Providers in `src/lib/server/hey.ts` look at each tool's own tables and say
  what matters now; only read marks and the focus settings are stored.
- Today's providers: open to-dos overdue or due today; schedule entries happening today (one notification per
  entry, even over several days); Message Board comments from the last 14 days; check-ins waiting for an answer.
- A tool switched off in a project sends nothing.
- An item's key decides when it is new again. A to-do's key includes its due date, so moving the date brings it
  back; each check-in round is new.
- Read marks older than 90 days are dropped.
- Quiet hours (off by default, 18:00–08:00, optionally all weekend) and a manual pause (an hour, 3 hours, until
  tomorrow) only hide the badge. When both apply, the later end wins.
- A new tool that feeds Hey! adds a provider to `heyProviders`, a target type in `src/lib/hey.ts` and its route
  in `src/lib/hey-href.ts`.
