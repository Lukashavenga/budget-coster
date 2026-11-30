# Dream Machine config: Budget Coster

- Who it's for: the owner and their partner, running their household budget (it replaces a yearly spreadsheet), mostly on phones.
- Root agent file: `CLAUDE.md`. Limit: about 100 lines as an index. Keep its "Project Board" section as it is; it is the owner's standing instruction.
- Child-docs folder: `.agent/`. Limit: about 200 lines per doc.
- Check command: `npm run typecheck && npm run typecheck:functions && npm run build` (no test suite yet).
- Run the app for screenshots: `npm ci && npm run dev`, then `http://localhost:5173` (local-only, no sign-in; see README). Use example data, never real figures.
- Auto-merge: the repo has no auto-merge workflow. After the check command passes and every check run on the PR's head commit has succeeded (wait up to 15 minutes), squash-merge it yourself: `gh api -X PUT repos/Lukashavenga/coster-budget/pulls/<number>/merge -f merge_method=squash`. If a check fails, leave it open and set `autoMerge.state` to "failed" in the journal. Never merge the proposals PR.
- Dream Journal: https://claude.ai/artifact/NJCARkEYqrs8RP1YDZ2Zig, journal key `coster-budget`, display name "Budget Coster".
- Never touch: `.env*`, `.dev.vars*`, `wrangler.toml`, `.github/workflows/`, `migrations/`.
