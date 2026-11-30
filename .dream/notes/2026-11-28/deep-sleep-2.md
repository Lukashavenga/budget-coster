# Deep sleep 2026-11-28, round 2 (test the dreams)

Checked the 13 ideas in `rem-1.md` and the two `deep-sleep-1.md` flags against `abb471e`. No code changed. The app ran with `npm run dev` (local-only, the sample budget from `seed.ts`, an invented 11-row bunq CSV, and the backup clock set to 40 days ago so the nudge shows). Today is day 5/30 of "December 2026" (payday 24).

## Answers to the four checks in `rem-1.md`
- **Does a conflict drop txns?** Yes, and more than "your last edit". On a 409 the whole local copy is replaced (`store.tsx:404-406` → `applyServer` → `replace`, `store.tsx:81-82,385-389`), so every change since the last successful push is lost. There's also a **silent** path: when the app opens (`store.tsx:483`) with dirty local edits and a newer server version, `refresh` replaces the copy with no notice (`store.tsx:437-438`). `UnlockPage.tsx:103-104` does the same on unlock. And `SyncNotice` only renders inside `Shell` (`Shell.tsx:43-53,115`). Quick add renders outside it (`App.tsx:19`), so on the phones' default screen the drop shows no message at all. When both phones are online, the race window is the 800 ms debounce plus the request (`store.tsx:466`). Offline edits widen it a lot.
- **`navigator.share` with a JSON file on iOS:** can't be checked here. Headless Chromium on Linux has neither `navigator.share` nor `canShare` (both came back `undefined`). From memory, not tested tonight: Chromium's file-share allowlist doesn't include `application/json`, so Android Chrome would refuse it. Guard with `canShare({ files })`, try a `text/plain` File that keeps the `.json` name, and fall back to the download.
- **Does the router take `#/add?amount=4`?** No. `read()` only accepts an exact match (`router.ts:5-7`), so `add?amount=4&line=…` falls back to the default route. Tested: at desktop width it opens Budget. On a phone it opens Quick add only because that's the phone default, and the amount is empty. A precedent for query parsing already exists: `App.tsx:29` (`#/signin?`).
- **How many Review cards would need a decision?** In the invented export, 6 of 11 rows had a suggestion: 4 "known shop", 1 salary, 1 "matches plan" (rent). **5 need a manual pick:** two transfers between people, one of them money coming in (deliberately not guessed, `bankMatch.ts:153-154`), plus Bol.com, HEMA and a bakery. Once rows are confirmed, learned rules (`bankMatch.ts:135`) cover repeat payees, so later imports leave fewer.

## Deep-sleep-1 flags
- **`UnlockPage.tsx:174` calls `downloadJSON` directly: confirmed.** That download is the legacy budget, which becomes the account's starting data (`UnlockPage.tsx:147,157`), so it is a real backup but doesn't reset the clock (`backup.ts:30,35-38`). Effect: one early nudge about 30 days later. Fix: also call `markExported()` there (one line). Nothing should break. Related: the `coster-budget:backup` key isn't tagged with an owner, and `wipeLocal` doesn't clear it (`store.tsx:311-314`). A different account signing in on the same browser inherits "last backup".
- **`backupDue()` writes localStorage during render: confirmed, harmless.** `backup.ts:46` writes `clockStart` with `notify=false`, called from render in `Shell.tsx:59` and `SettingsPage.tsx:23`. It's idempotent: under StrictMode's double render, the second call finds `clockStart`, and no event is fired. Moving it into an effect would only be tidier.

## Verdicts

### 1. Never lose a spend when two phones save at once: confirmed (worse than described)
- Evidence: see check 1 above. The drop also happens silently on open, and Quick add never shows the notice.
- Change: on a 409 (and in `refresh` when dirty), do a three-way merge of base, local and server, then push again. A base copy exists (`fromServer`, `store.tsx:374`), but it isn't updated after a successful push (`store.tsx:399-403`). It needs `fromServer.current = sent` there. Also show the notice outside `Shell`.
- Breaks: a plain union of `txns` brings deleted spends back. Deletes leave no trace (`store.tsx:173-174`, and the line and group deletes at `130-134` and `116-121`), which is why the base is needed. Bank rows change in place (status `store.tsx:180-183`, accept `213`, undo `225`), and accept rewrites txn amounts (`209`), so each row needs a side-picking rule. The `txnId`↔`bankId` links must stay consistent (`unlinkBank`, `264-276`). It's also a security-sensitive path (`sync.ts:115-118`).

### 2. Back up to iCloud / Google Drive in one tap: confirmed (small)
- Evidence: export is a plain anchor download (`importExport.ts:7-15`, called from `backup.ts:35-38`). Both buttons call it directly from a click (`Shell.tsx:71`, `SettingsPage.tsx:131`), so the user-activation rule for `share()` is met.
- Change: in `exportBackup`, use `canShare` → `navigator.share({ files })`, else the download. Call `markExported()` only after the share promise resolves (an `AbortError` means it was cancelled).
- Breaks: marking on cancel would reset the clock falsely. Desktop Safari also has `share()`, so decide whether desktop keeps the download. Also, the nudge never appears on Quick add (`App.tsx:19`), so a phone used only for Quick add never sees it.

### 3. A backup file that's locked like the budget: confirmed
- Evidence: `encrypt(vault, data)` takes any `VaultKey` (`crypto.ts:65-70`), and `deriveKey(password)` makes one with a fresh salt (`crypto.ts:46-57`), so a file envelope takes about 10 lines. Import would need to spot `{v,kdf,iv,ct}` before `normalizeData` (`importExport.ts:26-34`) and open it with `unlockEnvelope` (`crypto.ts:60-63`).
- Breaks: the copy says "the file isn't encrypted" (`SettingsPage.tsx:149`) and "Export an unencrypted copy" (`:129`). A forgotten file password makes the backup useless, and the backup exists for the forgotten-passphrase case. Separate from encryption: import "never overwrites a month you already have" (`store.tsx:83-91`), so restoring onto an account that still has those months restores nothing for them.

### 4. Unlock with Face ID: partly true (owner's call)
- True: a new device or a cleared browser means typing the passphrase again. Same-device re-entry is already handled by `rememberKey` (`crypto.ts:111-112`, `App.tsx:39`).
- Not as written: the key is derived straight from the passphrase and is non-extractable (`crypto.ts:46-56`, `extractable: false` at `:53`), so a PRF key can't wrap it. That needs either extractable derivation or envelope v2 (a data key wrapped per method, the same work as last night's recovery key). "A second way in if the passphrase is forgotten" is only true with v2. The wrapped blob has to be readable before unlock, which means server storage (`migrations/` is never-touch). Change-passphrase would invalidate it.

### 5. The payday check-in, for two: partly true
- Already there: over-plan lines from the last finished period (`insights.ts:46-67`), totals from `computeMonth`, Copy to next (`BudgetPage.tsx:100-106`) and Start from (`:108-111`).
- Missing: no "seen this month's check-in" flag anywhere, and no "saved" or "biggest surprise" figure.
- Breaks: Quick add creates the new month from the last plan on the first spend (`QuickAddPage.tsx:116`), so on phones the "start" moment passes silently, and step 2 must handle a month that already exists. A flag in `AppData` syncs to both phones but needs `normalizeData` to accept it. A localStorage flag would show the card once per phone.

### 6. Review bank rows one card at a time: confirmed
- Evidence: there are per-row ✓ ⇄ × buttons (`ReviewPage.tsx:229-236`), bulk "Confirm N suggested" (`:153-155`), and Undo on matched rows (`:238`, reducer `store.tsx:217-227`). With the sample data, 5 cards out of 11 would need a pick. See the shot.
- Change: a card view over `fresh` that reuses `suggest`, `acceptItem` and `LinePicker`, plus an Undo toast. Use a toast rather than shake-to-undo, since iOS motion needs a permission prompt.
- Breaks: incoming rows have no suggestion on purpose, so "swipe right = accept" must do nothing for them. The picker's "create line" (`onCreate`, `:214`) has to fit in a card.

### 7. Take the grocery list into the shop: partly true
- True: Groceries is a weekly cost model (`types.ts:99-117`, `qty × price × perWeek`) with no checked state. "Use as plan" writes a monthly plan (`GroceriesPage.tsx:144`). Logging at checkout would be an `addTxn` on the target line, which is easy.
- Not quite: it's a list of typical weekly items, not this trip's list. Live ticks need partner logins and a realtime channel (sync only pulls on open and focus, `store.tsx:481-488`).
- Breaks: storing ticks in `sandbox` means two phones in the shop produce conflicts, and those hit idea 1's drop.

### 8. A badge on the app icon: confirmed (needs the manifest)
- Evidence: there's no manifest (`index.html` has no `rel=manifest`, and `public/` holds icons only). The count already exists (`Shell.tsx:93`).
- Breaks: the badge goes stale once rows are cleared on the other phone, until this one opens. From memory, not tested: iOS only shows badges after notification permission is granted.

### 9. "Hey Siri, log four euros coffee": partly true
- Not today: the router drops query strings (check 3).
- Change: split on `?` in `read()` and seed `digits` and `lineId` in Quick add (`QuickAddPage.tsx:39-40`). Then clear the params with `history.replaceState`, otherwise a reload fills them in again.
- Breaks: line ids are `uid()` for lines people create (e.g. `ReviewPage.tsx:52`). Only sample lines have readable ids like `eatingout`, so `line=` has to match by name.

### 10. Savings goals with a face: confirmed
- Evidence: `Line` has only `id`, `name`, `plan`, `auto` and `fromSavings` (`types.ts:10-21`).
- Change: optional `goal { target, date, emoji }` on a line, with progress summed over months by line id.
- Breaks: `normalizeData`/`migrate.ts` must keep the new field. A renamed or recreated line splits the history, because matching is by id (`history.ts`). `copyMonth` clones lines (`store.tsx:51-56`), so the goal travels with them. That's fine.

### 11. "Ziggo went up by €4": confirmed (small)
- Evidence: insights already group bank rows by `payeeKey`, but only for the previous period (`insights.ts:84-115`). Bank rows are never pruned (`store.tsx:175-179`), so the history is there for anyone who imports regularly.
- Breaks: `payeeKey` drops digits and keeps 3 words (`bankMatch.ts:73-87`), so different payees can merge. Insights are capped at 6 and ranked by euros (`insights.ts:119-122`), so a €4 rise sinks unless it's ranked by yearly cost. "Update plan" for this and later months has no action yet: `updateLine` covers one month only (`store.tsx:126-129`).

### 12. Snap a receipt, read on the phone: partly true (heavy)
- True: Quick add is keypad-only.
- Not as written: "the photo never leaves the phone" only holds if the Tesseract core and language data (several MB) are self-hosted and lazy-loaded. By default they come from a CDN. The app has 3 runtime dependencies today (`package.json`). Totals on Dutch thermal receipts are unreliable, so the keypad still confirms the amount.

### 13. Ask your budget a question: partly true (owner's call)
- True: a rules-based "what if" is possible from `computeMonth`'s `left` per line.
- Not as written: future months usually have no plan until someone copies one or logs a spend, so "€1.140 unplanned in February" would have to be projected from the latest plan (`previousPlanKey`). The language-model version sends decrypted figures off the device, against the README's "server can't read it".

## Summary
| # | Verdict | Size |
| --- | --- | --- |
| 1 | confirmed (worse) | medium, sensitive |
| 2 | confirmed | small |
| 3 | confirmed | small–medium |
| 4 | partly true | large, owner |
| 5 | partly true | medium |
| 6 | confirmed | medium |
| 7 | partly true | medium |
| 8 | confirmed | small, after manifest |
| 9 | partly true | small |
| 10 | confirmed | medium |
| 11 | confirmed | small |
| 12 | partly true | large |
| 13 | partly true | medium / owner |
| DS1 `UnlockPage:174` | confirmed | one line |
| DS1 render write | confirmed, harmless | none |

## Screenshots (`shots/`, 390x844, JPEG q70, 24–37 KB)
- `before-quick-add.jpg`: the phone default screen. It has no nav, no sync notice and no backup nudge (ideas 1, 2, 9, 12).
- `before-budget-nudge.jpg`: Budget with "Backup due" and Export JSON at the top (ideas 2, 3, 5, 10, 11, 13).
- `before-settings-data.jpg`: "Your data" with Export/Import and "the file isn't encrypted" (ideas 2, 3).
- `before-review-inbox.jpg`: 11 invented rows, "Confirm 6 suggested", rows without a pick (idea 6).
- `before-groceries.jpg`: the sandbox planner, empty in the sample (idea 7).

No Unlock shot: Unlock doesn't appear in local-only mode.
