# Deep sleep 2026-11-27, round 1

Window: since the 2026-11-26 journal entry. One commit on main (`0a9d21b`); `4fa9586` and PR #12 (`origin/dream/2026-11-26`, open) read for context.

## Notes
- Dream Machine v2: the night now alternates deep sleep 1-3 with REM 1-3, REM works as a UX researcher, the night opens two PRs (`dream/<date>` auto-merged, `dream/<date>-proposals` for review), and waking up writes the Dream Journal instead of a brief. `brief-template.md` is gone. `0a9d21b`
- v2 moves the PR-opening rule (`gh api .../pulls`, not `gh pr create`) into `waking-up.md` and adds a self-merge step via `gh api -X PUT .../merge` because the repo has no auto-merge workflow. `0a9d21b`
- `.dream/.gitignore` keeps `notes/*/shots/` out of git (screenshots go to the journal). `0a9d21b`
- PR #12 (last night) only adds notes, candidates and a brief under `.dream/`; it makes no code fixes, so nothing tonight duplicates it. Its `.dream/briefs/2026-11-26.md` follows the v1 brief format that v2 dropped.

## Memory issues
- Project memory `budget.md` (Career project) says the app is "local-first ... hosted on GitHub Pages". The code says otherwise: Cloudflare Pages project `coster-budget` + D1 + Better Auth, client-side encrypted sync (`wrangler.toml`, `README.md` Deploy, `functions/_betterAuth.ts`). Plainly wrong, but this phase can't write memory: the main session should correct it.
- The same `budget.md` holds a second, stale "Project Board ... Current status" (2026-11-10, PR #4), while `/areas/budget-coster.md` has the current one (2026-11-26, PR #13). Two status blocks for one board project; the main session should drop or point the old one at `budget-coster`.
- `/areas/budget-coster.md` status says "waiting on: tonight's 03:03 run" and doesn't list PR #12 as still open. Update when tonight's PR is opened (per `CLAUDE.md` Project Board rule).
- `README.md` "How it works" doesn't describe the Groceries page (`#/groceries`, `src/pages/GroceriesPage.tsx`). A gap, not a wrong fact; left alone.
- `.agent/` (child-docs folder in config) still doesn't exist; `CLAUDE.md` still has only the Project Board section. Unchanged since last night.

## Fixes applied
- `7cebf35` dream: list all pages in the README code section. `README.md` listed `src/pages` as "Budget, Quick add, Settings"; the folder also has Review, Groceries, Sign in and Unlock. One line, check command passes.

## Fixes skipped (with reason)
- Correcting the GitHub Pages / duplicate status facts in memory: this phase has read-only memory access; handed to the main session above.
- Adding Groceries to README "How it works": new content, not a stale-fact fix.
- Repo index in `CLAUDE.md` / creating `.agent/`: restructures docs, waking up's job (also journal item i3 from last night).
- Removing the v1-format brief in PR #12: that's on an open branch this phase doesn't touch.
