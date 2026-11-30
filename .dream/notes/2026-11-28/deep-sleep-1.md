# Deep sleep 2026-11-28, round 1

Window: since the 2026-11-27 journal entry. Two commits on main after `0a9d21b`: `158f458`, `abb471e`. No open decisions.

## Notes
- `158f458` Dream 2026-11-27 (#14) merged: last night's notes plus the README pages fix (`7cebf35`). Only `.dream/` and one README line.
- `abb471e` (#15) backup-due reminder: new `src/lib/backup.ts` keeps per-device export time in localStorage `coster-budget:backup`; after 30 days `BackupNudge` in `Shell.tsx` offers Export JSON or a 7-day snooze; Settings shows last backup. Settings' Export button now calls `exportBackup()` (resets the clock). Existing budgets get 30 days' grace. This is last night's proposal `7616c88`, landed by the owner.
- `UnlockPage.tsx:174` still calls `downloadJSON` directly for the legacy-plaintext backup, so that download doesn't reset the backup clock. Probably fine (it's the pre-encryption budget), worth a look in round 2.
- `backupDue()` writes `clockStart` to localStorage during render (side effect in render). Harmless today; note only.
- Check command passes on `abb471e`.

## Memory issues
- `CLAUDE.md` (9 lines, Project Board only) has no facts that the new code contradicts. `.agent/` still doesn't exist.
- README gaps, not wrong facts: "How it works" doesn't mention the backup reminder or the second localStorage key `coster-budget:backup` (line 86 names only `coster-budget:v1`); `src/lib` list (line 90) is a partial list. Left for waking up / proposals.
- Carried from last night for the main session (this phase can't write memory): project memory `budget.md` says GitHub Pages / local-first (wrong: Cloudflare Pages + D1), and holds a duplicate stale Project Board status; `/areas/budget-coster.md` status should now show #14 and #15 merged and PR #12 still open.

## Fixes applied
- None. Nothing in the window is a plainly wrong fact, typo, broken link or unused code.

## Fixes skipped (with reason)
- Documenting the backup reminder / `coster-budget:backup` key in README: new content, not a stale-fact fix.
- Un-exporting `BACKUP_EVERY_DAYS` / `markExported` (not imported elsewhere): taste, not dead code.
- Memory corrections above: read-only memory in this phase.
