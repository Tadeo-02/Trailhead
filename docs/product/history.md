# Version history

All rules on this page are built unless marked **not built yet**.

- A project links one GitHub repository (`owner/name`, a github.com URL or an SSH address all work).
- Data comes from the GitHub REST API, not from a local clone
  ([decision 0007](../decisions/0007-version-history-from-github.md)). Public repositories work without a token;
  `GITHUB_TOKEN` raises limits and opens private ones.
- Opening the page syncs when the last sync is over 15 minutes old and didn't fail. The first sync reads at most
  300 merged PRs and 600 commits.
- One entry per merged PR, plus one per commit made straight on the default branch (merge commits left out).
- Entries are grouped by release, or by week when there are no releases.
- Entries are explained by rules from Conventional Commits: `feat` is New, `fix` is Fixed, and so on; docs, tests,
  CI and chores go under "Behind the scenes". No AI summaries.
