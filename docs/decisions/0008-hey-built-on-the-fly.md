# 0008: Hey! is computed on the fly, not stored

Status: accepted, 2026-12-13.

## Context

Stored notifications go stale: a to-do gets done or its date moves, and the stored item still says it is due.

## Decision

Hey! stores no notifications. Each tool has a provider that looks at its own tables and returns what matters now.
Only read marks (by a key) and focus settings are stored.

## Consequences

- A notification disappears when its cause does, with no cleanup.
- An item's key decides when it counts as new again (e.g. a to-do's key holds its due date).
- A new tool joins Hey! by adding a provider, not by writing notifications.
