# 0003: Agents can't delete

Status: accepted, 2026-12-13.

## Context

Agents act on their own and can misread a name. A wrong delete loses the owner's work, and there is no undo.

## Decision

The MCP server has no delete tools. Agents can create and update. Deleting anything, renaming projects and
switching tools on or off stay in the app. A test fails if a tool name starts with `delete`. Write tools are
annotated as not destructive.

## Consequences

- An agent asks the owner to delete things.
- Updating stays possible, so an agent can still overwrite a doc's body; `update_doc` replaces it whole.
