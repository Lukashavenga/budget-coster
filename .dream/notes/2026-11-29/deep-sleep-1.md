# Deep sleep 2026-11-29, round 1

Window: since the 2026-11-28 journal entry. One commit on main: `78ed546`. No open decisions.

## Notes
- `78ed546` (#16) merged last night's notes, mockups and candidates; `.dream/` only, no code. Last code change is still `abb471e` (#15, backup-due reminder).
- #16 was merged with the GitHub MCP tools, not `gh api`: the `gh` token is invalid here (`gh auth status` fails). `.dream/config.md` (Auto-merge) and `.dream/prompts/waking-up.md:17` still say to use `gh api`, so waking up should use the MCP tools tonight.
- Open PRs: #17 proposals (Quick add notices, owner's call); #12 (2026-11-26 notes only, stale).
- Check command passes on `78ed546`.

## Memory issues
- `CLAUDE.md` (9 lines, Project Board only) has no facts that the code contradicts. `.agent/` still doesn't exist.
- Not real memory, but stale: the `gh api` instructions in `.dream/config.md` and `.dream/prompts/waking-up.md`. Left for the owner (Dream Machine setup, not a repo fact).
- Carried for the main session (read-only here): project memory `budget.md` still says GitHub Pages / local-first (wrong: Cloudflare Pages + D1).

## Fixes applied
- None. Nothing in the window is a typo, broken link, garbled text, unused code or wrong memory fact.

## Fixes skipped (with reason)
- Rewriting the `gh api` steps in `.dream/config.md` / `waking-up.md`: changes how the Dream Machine itself runs, which is the owner's setup, not a mechanical fact fix.
- README gaps from last night (`coster-budget:backup` key): new content, not a stale fact.

## Candidates
- `gh api` for PRs: raised to 4 and revised (now: GitHub MCP tools; `gh` token invalid). Auto-merge: raised to 3, merge command revised the same way.
- No index / `.agent/`: 4. Cloudflare stack: 3. Backup key: 2. Proposals as owner PR: unchanged (1, #17 not merged yet).
