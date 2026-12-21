# Trailhead

Read [docs/index.md](docs/index.md) first. It lists the product rules, standards and decisions, and which page
to read for each task. Its rules are strict.

- If the owner's request or the code contradicts the wiki, stop and ask the owner which one is right.
- Never invent a product rule. If the wiki doesn't answer it, or a change adds or changes a rule, propose the
  wiki update and wait for the owner's OK before building on it.
- After building anything, always run the `reviewer` subagent on it, and fix what it finds, before calling the
  work done.
- Never put `Co-Authored-By: Claude`, `Claude-Session:` or "Generated with Claude Code" in commits or PRs.
  Branch names never contain "claude". Push only when the owner says so; the owner opens PRs.
- Using Trailhead's MCP server from another repository is explained in [AGENTS.md](AGENTS.md), not here.
- The owner is learning this codebase: talk in short, plain sentences and say why, not only what.
