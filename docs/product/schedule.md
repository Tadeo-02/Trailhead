# Schedule

All rules on this page are built unless marked **not built yet**.

- Entries are events or milestones, each with a start day and an optional last day (inclusive).
- Events may have a start and end time (`HH:MM`, local, no time zone). Milestones are always all day; an event
  without a start time is too.
- The month grid starts its weeks on Sunday (`WEEK_STARTS_ON`).
- A project's own start and end dates show on its calendar as flag marks. An ongoing project gets only a start
  mark; one that starts and ends the same day gets one mark.
- Each project has an iCal feed at `/projects/<id>/schedule.ics`. It has no token or password yet: the app is
  only reachable on the owner's computer.
- Due to-dos show on the schedule next to its entries.
