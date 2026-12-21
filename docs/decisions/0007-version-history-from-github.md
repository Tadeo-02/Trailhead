# 0007: Version history comes from GitHub, read by rules

Status: accepted, 2026-12-14.

## Context

The owner wants a plain-language changelog of each project's repository without keeping clones around.

## Decision

Version history syncs merged PRs, commits and releases through the GitHub REST API (`src/lib/server/github.ts`)
and explains them with rules based on Conventional Commits (`src/lib/history.ts`). No AI summaries.

## Consequences

- Commit and PR titles must use Conventional Commits, or entries land under "Other changes".
- Private repositories need `GITHUB_TOKEN`.
- AI summaries could come later through MCP; that would be a new decision.
