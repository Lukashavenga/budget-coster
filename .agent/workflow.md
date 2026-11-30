# Workflow

- Open and merge PRs with the GitHub MCP tools (`create_pull_request`, `merge_pull_request`): `gh pr create` fails (no GraphQL) and the `gh` CLI token is invalid here, so `gh api` fails too (as of 2026-11-29).
- No auto-merge workflow (`.github/workflows/` has only `deploy.yml`): the nightly Dream notes PR is squash-merged by the Dream Machine after checks pass, via MCP `merge_pull_request` (#16, 2026-11-29); the config's `gh api -X PUT .../merge` no longer works here.
