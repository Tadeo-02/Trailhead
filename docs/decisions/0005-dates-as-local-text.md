# 0005: Dates are `YYYY-MM-DD` text in local time

Status: accepted, 2026-12-13.

## Context

Due dates, schedule days, check-in rounds and project dates are calendar days, not moments. Storing them as
timestamps shifts them across time zones and midnight.

## Decision

Calendar days are stored and passed (also through MCP) as `YYYY-MM-DD` text in the owner's local time. Times of
day are `HH:MM`, 24-hour, with no time zone ("floating"). Weeks start on Sunday. Moments that really are moments
(when something was created, when a PR merged) stay timestamps.

## Consequences

- Comparing two days is plain string comparison.
- "Today" comes from `localIsoDate()`, never from `toISOString()`, which is UTC.
