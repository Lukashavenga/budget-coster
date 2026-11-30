# Waking up, 2026-11-29

## Memory cleanup
Sunday, so cleanup ran (`f5c588d`).
- Promoted (each checked against the repo first):
  - PRs are opened and merged with the GitHub MCP tools; `gh pr create` and `gh api` fail here → `.agent/workflow.md`.
  - No auto-merge workflow (`.github/workflows/` has only `deploy.yml`); the notes PR is squash-merged by the Dream Machine via MCP → `.agent/workflow.md`.
  - Stack is Cloudflare Pages + Functions, D1, Better Auth, with client-side encrypted sync (`wrangler.toml`, `README.md`, `functions/_betterAuth.ts`) → `.agent/architecture.md`.
  - "No index / no `.agent/`": resolved by creating `.agent/` and an Index section in `CLAUDE.md` above the Project Board section, which is unchanged.
- Expired: nothing (the oldest remaining candidate is from 2026-11-28).
- Merged or split: nothing. `CLAUDE.md` is 14 lines; each child doc is 4 lines.
- Left as candidates: backup key `coster-budget:backup` (2 nights), proposals landing as the owner's PR (1 night).
- One line per promoted item is in `.dream/log.md`.

## How each phase went (UTC)
- Deep sleep 1 (02:05–02:06): one commit in the window (`78ed546`, notes only). No fixes applied. Candidates: MCP for PRs and auto-merge revised (the `gh` token is invalid here), Cloudflare stack reached 3.
- REM 1 (02:06–02:10): 12 ideas from parts earlier nights skipped: bank import, payday cycle, plan edits across months, savings, privacy, first run, Groceries and the Dutch context.
- Deep sleep 2 (02:10–02:15): 9 confirmed, 3 partly true, 0 wrong; 8 "before" screenshots. Worst finding: an ING export imports every row as money in, under the wrong payee.
- REM 2 (02:15–02:20): 4 reimagined (ING import with an all-money-in guard, weekend-aware payday, "this month and later" plan edits, paste any grocery list), 4 concept mockups.
- Deep sleep 3 (02:20–02:23): built `35f3500` (read ING's Af/Bij column) on the proposals branch; check passed; bunq, Revolut and generic CSV output byte-identical to before. Dropped the weekend payday (about 20 call sites in 9 files).
- REM 3 (02:23–02:25): storyboard of 3 items (pr: ING exports read the right way round; you: check one ING file and clear old ING rows before re-importing; idea: "Only December · December and later").
- Waking up (02:25–02:26): memory cleanup and notes committed; check command passed.

## Notes
- Last night's notes PR #16 was merged at the start of tonight with the GitHub MCP tool, because the `gh` token is invalid here.
- PR #17 (2026-11-28 proposals) and #12 (2026-11-26 notes, stale) are still open.
- Waking up's PR and merge steps use the GitHub MCP tools instead of `gh api`, because `gh` fails here.
- Screenshots are gitignored; they go to the Dream Journal.
