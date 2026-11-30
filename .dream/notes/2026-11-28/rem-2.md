# REM 2026-11-28, pass 2 (reimagine)

Read: `.dream/config.md`, `decisions.md`, `deep-sleep-1.md`, `rem-1.md`, `deep-sleep-2.md`, and the code the ideas touch (`Shell.tsx`, `QuickAddPage.tsx`, `App.tsx`, `store.tsx:370-470`, `backup.ts`, `SettingsPage.tsx:120-163`, `UnlockPage.tsx:98-104,165-180`, `ReviewPage.tsx:140-240`, `styles.css`). Dream Journal `decisions` is still empty, so nothing is dropped or parked for "later".

Deep sleep 2 proved none of the 13 ideas wrong, so none are dropped. It sharpened several, and those corrections are built in below. Most important: a conflict replaces the **whole** local copy (everything since the last successful push, not just "your last edit"). It also happens **silently** on open (`store.tsx:437-438`), and neither `SyncNotice` nor `BackupNudge` renders on Quick add, which sits outside `Shell` (`App.tsx:19`) and is the default screen on phones.

## The four I'd take forward
| # | Idea | From rem-1 | Kind | Size |
| --- | --- | --- | --- | --- |
| A | Quick add shows what went wrong (sync notice + backup nudge), honestly | 1 + 2 (the gap DS2 found) | UI, store copy | small, **build tonight** |
| B | Never lose a spend: merge both phones' changes | 1 | sync logic + UI | medium, sensitive |
| C | A backup you can find and trust: share sheet + password lock | 2 + 3 + DS1 flag | UI + crypto reuse | small–medium |
| D | Review bank rows one card at a time | 6 | UI | medium |

Left for later passes, not dropped: 5 payday check-in (partly true, needs a synced "seen" flag), 11 "Ziggo went up" (small, but needs ranking by yearly cost), 9 Siri deep link (small once the router splits on `?`), 10 savings goals, 8 app badge (needs the manifest). 4, 12, 13 remain owner calls or heavy. 7 waits on partner logins and B.

Mockups use the real tokens, fonts and components from `src/styles.css` (`--bg #050807`, `--ink #e8ece9`, `--amber #e0a458`, `--accent-strong #6fbf92`, Instrument Serif / Geist / Geist Mono / Bricolage Grotesque, `.glass`, `.chip`, `.key`, `.sync-notice`, `.backup-nudge`), and the copy and example data from the before shots. Source is in `mockups/*.html`, built and rendered by a script kept in the scratchpad (not committed). Each page links Google Fonts the same way `index.html` does and otherwise falls back to Georgia/system fonts.

---

## A. Quick add shows what went wrong, honestly

**Why.** On the phone's default screen, a sync conflict throws away spends with no message, and a due backup never shows. The person only learns about it if they open Budget, and by then they don't know what's missing. This is the cheapest fix with the most trust value, and it's the visible half of B.

**The improved experience**
1. The partner's phone saves first. This phone's push gets a 409 (or, on open, `refresh` finds a newer server copy while this phone has unsaved changes).
2. Quick add shows the same amber notice that `Shell` shows, right under the header: **"Another phone saved first."** The copy says what really happened: the changes made here since the last save weren't kept (DS2: it's everything since the last push, `store.tsx:385-389,404-406`).
3. *(Second commit, optional)* The notice lists the spends that were lost, by line, amount and time ("Eating out & take-away · €4,20 · 08:41"). It works this out by comparing local `txns` with the server's by `id` before `replace`. It offers **"Add both back"** (re-dispatch `addTxn` with the same ids) or **"Leave them out"**. Since the base copy isn't reliable yet (DS2: `fromServer` isn't updated after a push), a spend the *other* phone deleted would also be listed. That's fine here, because the person decides.
4. Below it, a compact backup nudge on one line: **"Backup due.** 40 days since this phone's last export." with **Export** and **Later** (Later = the existing 7-day `snooze`).
5. Dismissing either notice on Quick add also dismisses it in `Shell`. Today `SyncNotice` keeps "hidden" in local state, so switching screens would bring it back, and the dismissal moves into the store.
6. The keypad and Save stay in place. Both notices are short enough that the keypad (`margin-top: auto`) just loses some of its slack. See the shot at 390x844 with both showing.

Borrowed: the principle behind Linear's offline mode (rem-1: people should never meet "your edit was not saved", [linear.app](https://linear.app/docs/offline-mode)). Until B makes that true, the next best thing is to say exactly what was lost and offer it back. Left out: modal dialogs. Quick add is a 5-second screen, and a blocking dialog would be worse than the bug.

```mermaid
flowchart TD
  S[Spend saved on this phone] --> P{Push to cloud}
  P -->|ok| OK[Synced]
  P -->|409: other phone saved first| R[Server copy replaces local]
  O[App opens / focus] --> F{refresh: server newer<br/>and local dirty?}
  F -->|yes| R
  F -->|no| OK
  R --> N[Notice set in store<br/>'Another phone saved first...']
  N --> W{Which screen?}
  W -->|Shell pages| SN[SyncNotice in Shell]
  W -->|Quick add - phone default| QN[Same notice on Quick add<br/>NEW]
  QN --> L{Lost spends listed?<br/>optional 2nd commit}
  L -->|Add back| AB[addTxn with same ids -> push]
  L -->|Leave them out| D[Dismiss in store - gone everywhere]
  SN --> D
  B[backupDue: 30+ days] --> QB[Compact nudge on Quick add<br/>Export / Later]
```

Shots: `shots/before-quick-add.jpg` (no notice, no nudge) → `shots/after-quick-add-notices.jpg` (amber "Another phone saved first", two lost spends with "Add both back", compact "Backup due" with Export / Later, keypad and Save still on screen).

---

## B. Never lose a spend when two phones save at once

**Why.** The household shares one login today, so two phones logging spends on the same evening is normal, not an edge case. Replacing the local copy is the one place where the app quietly loses money data. A is the honest notice, and B removes the need for it in almost every case.

**The improved experience**
1. Both phones log spends within the same second (or one was offline in the shop).
2. On the 409, or in `refresh` when dirty, the app does a **three-way merge** of base, local and server inside the decrypted data. The server still only sees ciphertext.
   - `txns`: keep every id added on either side; drop an id only if it was in base and one side deleted it (DS2: a plain union brings deletes back, `store.tsx:173-174`).
   - Plan edits (`months[k].groups/lines`): field-level. If only one side changed a field, take that side. If both changed the same field, take the server's and record a **clash**.
   - Bank rows: status changes in place (`store.tsx:180-183,213,225`), and accept rewrites txn amounts (`209`). The rule: matched beats new, the newer action wins otherwise, and `txnId`↔`bankId` links get repaired afterwards (`unlinkBank`, `264-276`).
   - Then push the merged copy against the server version.
3. The person sees a calm green line instead of amber: **"Both phones saved at once. Kept everything."** with the two spends listed for a few seconds.
4. Only a real clash asks anything: "Clothing plan was changed on both. Kept the other phone's €80 (yours: €60). **Use mine**".
5. Prerequisite from DS2: `fromServer.current = sent` after a successful push (`store.tsx:399-403`), so the base is right. Without it a three-way merge is guesswork. It's worth landing on its own, with a comment, before the merge.

Borrowed: Actual Budget (local-first, encrypted) merges per field so concurrent edits from several devices never discard each other ([jlongster.com](https://jlongster.com/using-crdts-in-the-wild)). Evil Martians' per-record merge rules are the light version that fits a JSON blob ([evilmartians.com](https://evilmartians.com/chronicles/cool-front-end-arts-of-local-first-storage-sync-and-conflicts)). Left out: a full CRDT or op log. Too much machinery for two people and one document.

```mermaid
flowchart TD
  C[409 conflict or dirty refresh] --> B0{Base copy known?<br/>fromServer = last pushed}
  B0 -->|no - today| X[Fallback: A's notice + add back]
  B0 -->|yes| M[Three-way merge: base / local / server]
  M --> T[txns: union of adds,<br/>deletes only if in base]
  M --> PL[plan fields: one-side change wins;<br/>both changed -> server + clash]
  M --> BK[bank rows: matched > new,<br/>repair txnId-bankId links]
  T & PL & BK --> PU{Push merged at server version}
  PU -->|ok| G[Green: 'Kept everything']
  PU -->|409 again| C
  PL -->|clash| K[Amber line: 'Kept other phone's €80 - Use mine']
```

Shots: `shots/before-quick-add.jpg` → `shots/after-sync-merge.jpg` (green "Both phones saved at once. Kept everything." listing this phone's €4,20 and the other phone's €63,40; one dashed clash line for Clothing with "Use mine"; the save that triggered it succeeded).

---

## C. A backup you can find and trust

**Why.** PR #15 makes people export, but on a phone the file lands in Downloads, where it's lost or wiped with the browser, and it's plaintext. Settings even says "the file isn't encrypted". The reminder is only worth it if the file ends up somewhere safe.

**The improved experience**
1. Settings › Your data: the copy changes to "Save a copy somewhere you'll find it again, like iCloud Drive or Google Drive."
2. **"Lock the file with a password"** is ticked by default in cloud mode, with a password field and one honest line: use a different password from your passphrase, keep it in your password manager, and without it the file can't be opened. DS2: a forgotten file password makes the backup useless, so it stays a visible, untickable choice and isn't forced.
3. **"Save a backup…"** On phones it opens the system share sheet with `coster-budget-2026-11-28.json`, so it goes to Files › iCloud Drive, Drive, or a message to the partner. Desktop keeps the download.
   - DS2 guards: `navigator.canShare({ files })` first. Try a `text/plain` File that keeps the `.json` name (Chromium refuses `application/json`), and fall back to the download.
   - Call `markExported()` only after `share()` resolves. An `AbortError` means it was cancelled, so the clock doesn't reset.
4. The status line reads "Last backup on this phone: 28 Oct · 31 days ago · locked".
5. Import spots the envelope (`{v,kdf,iv,ct}`) before `normalizeData` and asks for the file password (`deriveKey` + `encrypt`/`unlockEnvelope`, `crypto.ts:46-70`, about 10 lines each way).
6. Riding along: the legacy backup on Unlock (`UnlockPage.tsx:174`) calls `markExported()` too (DS1/DS2, one line).
7. Out of scope but noted for the owner: import never overwrites an existing month (`store.tsx:83-91`), so "restore" onto a live account restores nothing for those months. A real "Restore from backup" is a separate idea.

Borrowed: Bitwarden's password-protected export, readable without the original account, which matters when the account is what you lost ([bitwarden.com](https://bitwarden.com/help/encrypted-export/)). The web.dev share-files pattern with `canShare` fallback ([web.dev](https://web.dev/patterns/files/share-files)).

```mermaid
flowchart TD
  N[Backup nudge or Settings] --> L{Lock with password?<br/>default on in cloud mode}
  L -->|yes| E[deriveKey + encrypt -> envelope JSON]
  L -->|no| J[Plain JSON - for spreadsheets]
  E & J --> CS{canShare files?}
  CS -->|yes - phones| SH[System share sheet:<br/>Files / Drive / Messages]
  CS -->|no - desktop| DL[Download]
  SH -->|shared| MK[markExported]
  SH -->|AbortError| NO[Clock not reset]
  DL --> MK
  UL[Unlock: legacy backup download] --> MK
  MK --> ST['Last backup ... · locked']
```

Shots: `shots/before-settings-data.jpg` ("Export JSON", "the file isn't encrypted") → `shots/after-backup-share.jpg` (lock ticked, password field and warning, "Save a backup…", the system share sheet with the locked file and Save to Files / Drive / Messages). The share sheet is an impression of OS chrome, not app UI.

---

## D. Review bank rows one card at a time

**Why.** After an import, 5 of 11 sample rows still need a decision (DS2), each a dropdown and three tiny icon buttons in a crowded row. On a phone that's fiddly. One decision per screen is what phones do well, and it matches the "just clear the inbox" moment.

**The improved experience**
1. Review on a phone opens in **card mode** (the "List view" link switches back). "Confirm 6 suggested" has already cleared the easy ones, and the header says "6 confirmed · 5 left" with a progress bar.
2. One card: date, account, why there's no guess ("no guess yet"), payee in large type, description, amount in the serif.
3. "Which line?": the top lines as `.chip`s (same ranking as Quick add), plus "More…" for `LinePicker`, including "create line" (`onCreate`, `ReviewPage.tsx:214`, which must fit in a sheet).
4. **Tapping a line confirms and slides the next card in** (`acceptItem`). Two secondary buttons: "⇄ Between my accounts" and "× Ignore" (`bankStatus`).
5. Swipe left = ignore, right = skip (come back later). Swiping right does **not** accept, because incoming rows deliberately have no suggestion (DS2, `bankMatch.ts:153-154`).
6. Each decision leaves an **Undo toast** ("Cafe Voorbeeld → Eating out & take-away · Undo", reducer `bankUndo`, `store.tsx:217-227`). That's a toast, not shake-to-undo, which needs an iOS motion prompt (DS2).
7. At zero: "All caught up", and the nav badge disappears.

Borrowed: Copilot Money's "To review" queue you clear in seconds ([copilot.money](https://www.copilot.money/dispatch/to-review-card-for-mac)). Monarch's mobile one-by-one review ([monarch.com](https://www.monarch.com/review-on-the-go-and-smart-split)). Left out: gamified streaks, which don't fit the calm tone of the app.

```mermaid
flowchart TD
  I[Import bank export] --> CS[Confirm N suggested]
  CS --> Q{Rows left?}
  Q -->|no| Done[All caught up - badge cleared]
  Q -->|yes| Card[Card: payee, amount, date, why]
  Card -->|tap a line chip| A[acceptItem -> next card]
  Card -->|More...| LP[LinePicker sheet, incl. create line] --> A
  Card -->|Between my accounts| T[bankStatus transfer -> next]
  Card -->|Ignore / swipe left| G[bankStatus ignored -> next]
  Card -->|swipe right| SK[Skip, stays new -> back of queue]
  A & T & G --> U[Undo toast - bankUndo / status new]
  U --> Q
  SK --> Q
```

Shots: `shots/before-review-inbox.jpg` (list with dropdowns and ✓ ⇄ × per row) → `shots/after-review-cards.jpg` (card for Bol.com −€19,99, line chips, Between my accounts / Ignore, progress "6 confirmed · 5 left", Undo toast for Cafe Voorbeeld).

---

## Recommended build for deep sleep 3: A, notices on Quick add (one commit)

Small, reviewable, no data-model change, nothing in never-touch paths, and it closes the "silent" part of tonight's worst finding.

1. `src/components/Shell.tsx`: export `SyncNotice` and `BackupNudge`. Give `BackupNudge` a `compact` prop: one line, "**Backup due.** {days} days since this phone's last export." (or "No backup from this phone yet."), buttons **Export** (`exportBackup`) and **Later** (`snooze(7)`).
2. `src/lib/store.tsx`:
   - add a `dismissNotice()` to the sync context (clears `sync.notice`) so a dismissal holds across Shell ↔ Quick add, and use it in `SyncNotice` instead of local `hidden` state;
   - make the 409 copy honest (`:406`), e.g. "Another phone saved first. Changes made here since the last sync weren't saved.";
   - set the same notice in `refresh` when it replaces a dirty copy (`:437-438`, only when `m.dirty`).
3. `src/pages/QuickAddPage.tsx`: render `<SyncNotice /><BackupNudge compact />` between `.quick-head` and `.quick-left`.
4. `src/styles.css`: compact variant (`.backup-nudge.compact`: `flex-wrap: nowrap`, tighter padding, small buttons). The existing `.sync-notice` style works as is.
5. Check: `npm run typecheck && npm run typecheck:functions && npm run build`. Screenshot Quick add at 390x844 with `coster-budget:backup` set 40 days back, which shows the nudge. The sync notice can't be triggered in local-only mode, so verify it by reading the code, or by temporarily seeding `sync.notice` in dev only and not committing that.

Next, separate and in this order: the one-line `markExported()` on `UnlockPage.tsx:174` (own tiny commit). Then the "Add both back" list (A step 3). Then `fromServer.current = sent` after a push, which is B's prerequisite. Then B itself, as a proposal, not an auto-merge, because it's on the sync path.
