# Waking up, 2026-11-28

## Memory cleanup
Skipped: it is Saturday, and no memory file is over its limit (`CLAUDE.md` is 9 lines; `.agent/` does not exist). Nothing promoted, expired, merged or split. Two candidates reached 3 nights (`gh api` for PRs; no repo index / `.agent/`): they are due for promotion at the next cleanup (Sunday).

## How each phase went (UTC)
- Deep sleep 1 (02:04–02:05): no auto-merge fixes in the window (`158f458`, `abb471e`). Candidates: 4 raised, 2 added. Flagged the legacy Unlock download not resetting the backup clock.
- REM 1 (02:05–02:08): 13 ideas with researched sources.
- Deep sleep 2 (02:08–02:12): 7 confirmed, 6 partly true, 0 wrong; 5 "before" screenshots. Found sync conflicts drop every local change since the last save, silently on Quick add.
- REM 2 (02:12–02:17): 4 reimagined (Quick add notices, three-way sync merge, locked backup via share sheet, review cards), 4 concept mockups.
- Deep sleep 3 (02:17–02:21): built `9549fbb` (sync and backup notices on Quick add) and `044eeb1` (legacy backup counts as an export) on the proposals branch; check passed after each. Dropped "Add both back" and the sync merge (sync path, needs its own review).
- REM 3 (02:21–02:23): storyboard of 3 items (pr: Quick add notices; idea: never lose a spend; idea: locked backup to iCloud/Drive).
- Waking up: notes committed, PRs opened, journal written.

## Notes
- PR #15's body said the backup nudge would never show on Quick add; tonight's proposal changes that on purpose.
- PR #12 (Dream 2026-11-26) is still open and only adds `.dream/` notes.
- Screenshots are gitignored; they live in the Dream Journal.
