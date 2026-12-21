# 0009: The Card Table is the issue tracker

Status: accepted, 2026-12-21.

## Context

Coding agents in the owner's other repositories run workflow skills (mattpocock/skills: `to-spec`, `to-tickets`,
`triage`, `implement`, `wayfinder`) that expect an issue tracker: read one issue with its comments, comment,
parent and sub-issues, blocking links, and labels for triage states. They used text conventions inside card
notes instead, which lose comments (`update_card` replaces notes whole), load the whole board for every read,
and don't show in the app. A board used as a story map couldn't also hold triage, because columns were the only
state a card had.

## Decision

The Card Table is the issue tracker. Cards get comments, parent and blocked-by links, and free-form labels,
built into the data layer and the MCP tools. There is no separate issues tool, and GitHub Issues is not used.

## Consequences

- One place for bugs, tickets and user stories, in the app and for agents.
- A story map keeps its columns as activities; triage state moves to labels.
- New tables `card_comment`, `card_blocker` and `card_label`, and a nullable `card.parent_id`: additive, so
  `db:push` keeps data, and each has a primary key, so online sync copies them.
- Card numbers (`#12`) wait until there is an answer for two computers giving out the same number between syncs.
