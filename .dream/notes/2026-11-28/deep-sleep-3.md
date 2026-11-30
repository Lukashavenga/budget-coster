# Deep sleep 2026-11-28, round 3 (build)

No journal-approved items tonight (`decisions.md` empty). Built REM 2's idea A plus the one-line Unlock fix on `dream/2026-11-28-proposals` (from `abb471e`). Check command (`npm run typecheck && npm run typecheck:functions && npm run build`) passed after each commit. Not pushed.

## Built
### `9549fbb` Show sync and backup notices on Quick add
- `Shell.tsx`: exports `SyncNotice` and `BackupNudge`. `BackupNudge compact` is one line: "**Backup due.** Last one 40 days ago." (or "None from this device yet.") with **Export** / **Later** (Later = existing 7-day snooze, already shared via localStorage).
- `store.tsx`: new `dismissNotice()` on the store; `SyncNotice` uses it instead of local `hidden` state, so OK hides it on Quick add and every Shell page (and the same text can show again on a later conflict, which the old `hidden === notice` check blocked). 409 copy is now "Another device saved first. Changes made here since the last sync weren't kept." `refresh` sets "A newer copy from another device was loaded. …" when it replaces a dirty local copy that differs from the server's (was silent).
- `QuickAddPage.tsx`: renders both under the header. `styles.css`: compact variant, and while a notice shows Quick add tightens (gap 10px, amount 56px, keys 48px) so Save stays on screen at 390x844 (measured: Save bottom 822 with both notices; it was pushed to 916 before tightening).
- 4 files, +44/−11.

### `044eeb1` Count the pre-accounts backup download as an export
- `UnlockPage.tsx:175`: the legacy "Download backup" also calls `markExported()`. +2/−1.

## Dropped / not built
- **Idea B (merge both phones' changes)**: not built by instruction; it changes the sync path. Stays an idea (prerequisite `fromServer.current = sent` after a push, `store.tsx:399-403`).
- **A step 3 ("Add both back" lost-spend list)**: left out to keep the commit coffee-sized; it needs a local-vs-server txn diff before `replace` and its own review. Next candidate.
- Ideas C, D and the rest: not tonight's build.

## Not code
Nothing approved needs manual steps tonight.

## Screenshot
`shots/built-quick-add.jpg` (390x844, 31 KB): sample budget, backup clock 40 days back (`coster-budget:backup` → `lastExportAt`). The sync notice can't happen in local-only mode, so for the shot only it was seeded in `SyncInfo`'s initial state on the working tree and reverted before the amend; it is not in any commit. Also verified in the browser: OK and Later hide both notices, and the Budget page's nudge stays hidden after Later.

## How to test (for the PR body)
**9549fbb**
1. `npm run dev`, open `#/add` at phone width. In devtools: `localStorage.setItem('coster-budget:backup', JSON.stringify({ lastExportAt: Date.now() - 40*864e5 }))`, reload: one-line "Backup due" with Export / Later; keypad and Save still on screen.
2. Tap Later: gone here and on Budget. Export downloads the JSON and also clears it.
3. Sync notice (cloud mode, two browsers on one account): edit offline in A, save in B, bring A online → amber "Another device saved first…" on Quick add; OK, then go to Budget: it doesn't come back. Close A with an unsaved edit, save in B, reopen A → "A newer copy from another device was loaded…".

**044eeb1**
1. On an account with a pre-accounts budget, choose a passphrase and tap "Download backup".
2. `localStorage.getItem('coster-budget:backup')` now has `lastExportAt`; no "Backup due" for 30 days.
