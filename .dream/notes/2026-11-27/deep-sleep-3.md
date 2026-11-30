# Deep sleep 2026-11-27, round 3 (build)

Inputs: `rem-2.md` (build tonight: A), `decisions.md` (no approved journal items, so nothing approved to build first). Branch: `dream/2026-11-27-proposals` (based on `origin/main`, 0a9d21b). Not pushed.

## Built

### A. Backup-due reminder: `7616c88`
"Add a backup-due reminder after 30 days without an export". 4 files, +108 / -3.
- `src/lib/backup.ts` (new): one localStorage key, `coster-budget:backup` (named like the store's `coster-budget:v1`, not `coster.backup` as REM 2 wrote), holding `{ lastExportAt, clockStart, snoozeUntil }`. Every read and write is in try/catch. If storage is blocked, `backupDue()` returns not due. `clockStart` is set silently the first time a budget with txns or planned lines is seen, so existing users get 30 days of grace. Exports: `markExported`, `snooze(7)`, `lastExport`, `exportBackup(data)` (= `downloadJSON` + `markExported`), `backupDue(data, now)`, and `useBackupTick()`, which re-renders on export or snooze in this tab or another.
- `src/components/Shell.tsx`: `<BackupNudge />` after `<SyncNotice />`. Copy: "**Backup due.** Your last export from this device was 37 days ago (21 Oct). If this browser's data is cleared, a backup is the only way back." In cloud mode the last clause is "If the passphrase is ever lost". If there's no export yet: "You haven't exported a backup from this device yet." Buttons are [Export JSON] and "Remind me next week". Quick add is outside `Shell`, so it never shows there.
- `src/pages/SettingsPage.tsx`: Export JSON now calls `exportBackup`. A new mono line under the buttons: "Last backup on this device: 21 Oct · 37 days ago · the file isn't encrypted" (or "No backup from this device yet …"). Its dot is green, and amber when a backup is due.
- `src/styles.css`: `.backup-nudge` (calm accent tint `rgba(111,191,146,.07)`, `.28` border) and `.backup-last`, next to `.sync-notice`.
- Not touched: the export format, auth, crypto, migrations, or any never-touch path.
- Check: `npm run typecheck && npm run typecheck:functions && npm run build` passed after the commit.

**How to test** (`npm run dev`, phone width):
1. In devtools, run `localStorage.setItem('coster-budget:backup', JSON.stringify({ lastExportAt: Date.now() - 37*864e5 }))` and reload `#/budget`. You should see the green "Backup due" card at the top.
2. Tap "Remind me next week". The card goes away and stays away after a reload (`snoozeUntil` is now +7 days).
3. Settings › Your data should show "21 Oct · 37 days ago" with an amber dot. Tap Export JSON. The file downloads, the line changes to "today" with a green dot, and the card won't show again for 30 days.
4. Fresh browser, sample budget: no card on first load, because `clockStart` is set and the 30 days start counting.

Shots (390x844, JPEG q70):
- `shots/after-backup-nudge.jpg` (28 KB): the nudge on Budget.
- `shots/after-backup-settings.jpg` (36 KB): the "Last backup on this device" line, amber dot.

Both use the sample budget, with a seeded export date 37 days ago. A scripted check confirmed the snooze hides the card.

## Dropped

### B. Phone tab bar: not built tonight
It isn't clearly small and safe, so I didn't build it:
- `.sidebar` has `backdrop-filter` (`styles.css:49`), which makes it the containing block for `position: fixed`. A CSS-only bottom bar inside it would stick to the top bar, not the screen. So it needs a second `<nav>` rendered outside the sidebar in `Shell`, plus icons and a raised + button (REM 2's design).
- It changes every phone page, needs `.main` bottom padding, and needs a check against the JS-positioned fixed popovers (`styles.css:322,552`) and the swipe-to-change-month gesture. On top of the backup commit, that's more than one coffee-sized review.
- Next night: build it on its own as REM 2 describes (Shell: `<nav class="tabbar">` outside `.sidebar`, phone media query only; styles: hide `.nav` ≤760px, `padding-bottom: calc(… + env(safe-area-inset-bottom))` on the bar and `.main`).

## Steps for anything that isn't code
None tonight. There were no approved journal items.
