# REM 2026-11-28, pass 3 (storyboard)

Read: `.dream/config.md`, `.dream/prompts/rem.md`, everything in `.dream/notes/2026-11-28/` (decisions, deep-sleep-1/2/3, rem-1/2), `git show 9549fbb 044eeb1` on `dream/2026-11-28-proposals`, and the Dream Journal (`nights` 2026-11-26 and 2026-11-27 for `coster-budget`; `decisions` is empty, so nothing is dropped or parked for "later").

Standing items from last night are not re-pitched: i2 "idea" phone tab bar and i3 "you" partner logins haven't changed tonight. One note on them: partner logins would remove the shared-login race behind item 2, but two phones on one login is how the household works today, so item 2 is needed either way. 2026-11-26's "you" items (Cloudflare Access, legacy plaintext purge) are also unchanged and stay out.

Last night's PR #15 said its nudge was "never on Quick add". Tonight's PR deliberately changes that, since Quick add is the phone default and a phone used only for Quick add never saw the reminder (deep-sleep-2, idea 2 "Breaks"). The morning PR body should say so.

## Ranking
| Rank | Item | Kind | Impact | Effort | Why this order |
| --- | --- | --- | --- | --- | --- |
| 1 | Quick add now says when a spend was lost or a backup is due | pr | 4 | 1 | Built, check passed, closes the silent-loss part of tonight's worst finding on the phones' default screen. |
| 2 | Never lose a spend when both phones save at once | idea | 5 | 3 | The one place the app quietly drops money data. Needs a base-copy fix first and owner review, since it's the sync path. |
| 3 | Save a locked backup straight to iCloud or Drive | idea | 4 | 2 | The reminder now reaches phones, but on a phone the file lands in Downloads, unencrypted. Small, reuses `crypto.ts`. |

Not picked: D (Review one card at a time; impact 3, effort 3, it can wait behind trust fixes). "Add both back" lost-spend list (A step 3) is folded into item 2 as its fallback rather than a separate card.

Shots checked with `ls .dream/notes/2026-11-28/shots/`: all ten paths below exist.

## Storyboard

### Item 1
- **kind:** pr
- **pr:** number: (tonight's proposals PR, fill in at waking up); branch `dream/2026-11-28-proposals`
- **title:** Quick add now says when a spend was lost or a backup is due
- **why:** on the phone's default screen, a sync conflict threw away spends with no message and a due backup never showed, so you only found out later on Budget, if at all.
- **impact:** 4
- **effort:** 1
- **research:**
  - name: Linear offline mode | url: https://linear.app/docs/offline-mode | how: people should never meet "your edit was not saved"; until merging lands, the next best thing is saying exactly what happened.
  - name: James Long, "Actual: Using CRDTs in the Wild" | url: https://jlongster.com/using-crdts-in-the-wild | how: an encrypted local-first budget app treats losing a device's edits as a bug, not an edge case.
- **diagram:**
```mermaid
flowchart TD
  S[Spend saved on this phone] --> P{Push to cloud}
  P -->|ok| OK[Synced]
  P -->|409: other phone saved first| R[Cloud copy replaces this phone's copy]
  O[App opens with unsaved changes] --> F{Cloud copy newer and different?}
  F -->|yes| R
  F -->|no| OK
  R --> N[Notice in store: 'Another device saved first. Changes made here since the last sync weren't kept.']
  N --> QA[Shown on Quick add - NEW]
  N --> SH[Shown on Shell pages]
  QA & SH -->|OK| D[dismissNotice - gone on every page]
  BD{30+ days since this phone's last export?} -->|yes| BN[One-line 'Backup due' on Quick add - NEW]
  BN -->|Export| E[Download + markExported]
  BN -->|Later| Z[Snooze 7 days, also hides it on Budget]
  UL[Unlock: legacy 'Download backup'] --> E
```
- **shots:**
  - src: shots/before-quick-add.jpg | caption: Before: Quick add, the phone's default screen, with no sync notice and no backup reminder, even 40 days after the last export.
  - src: shots/built-quick-add.jpg | caption: After (built): the amber sync notice and the one-line "Backup due" with Export / Later; the keypad and Save still fit at 390x844. The sync notice was seeded for this shot only.
- **proposal:** Quick add shows the same sync notice as the other pages plus a one-line backup nudge, and tightens its layout so Save stays on screen. The notice now says honestly that everything since the last sync was replaced, also appears when opening the app silently dropped unsaved changes, and OK hides it everywhere. The legacy backup on Unlock now resets the backup clock too.
- **evidence:**
  - commit `9549fbb` "Show sync and backup notices on Quick add" (`Shell.tsx`, `store.tsx`, `QuickAddPage.tsx`, `styles.css`; +44/−11), check passed
  - commit `044eeb1` "Count the pre-accounts backup download as an export" (`UnlockPage.tsx:175`, +2/−1), check passed
  - `src/pages/QuickAddPage.tsx:177-178` renders `<SyncNotice />` and `<BackupNudge compact />`; before, Quick add sat outside `Shell` (`App.tsx:19`), where `SyncNotice` only rendered
  - `src/lib/store.tsx:443-446`: `refresh` now sets a notice when it replaces dirty local changes (before: silent, deep-sleep-2 check 1)

### Item 2
- **kind:** idea
- **title:** Never lose a spend when both phones save at once
- **why:** you share one login, so two phones logging spends on the same evening is normal, and today the second phone's changes since its last sync are simply replaced.
- **impact:** 5
- **effort:** 3
- **research:**
  - name: James Long, "Actual: Using CRDTs in the Wild" | url: https://jlongster.com/using-crdts-in-the-wild | how: Actual Budget, encrypted and local-first, merges per field so edits from several offline devices never discard each other.
  - name: Evil Martians: local-first storage, sync and conflicts | url: https://evilmartians.com/chronicles/cool-front-end-arts-of-local-first-storage-sync-and-conflicts | how: per-record merge rules, the light alternative to a full CRDT that fits one JSON document.
  - name: Linear offline mode | url: https://linear.app/docs/offline-mode | how: offline changes are queued and merged on reconnect, so nobody sees a lost edit.
- **diagram:**
```mermaid
flowchart TD
  C[409 conflict or dirty refresh] --> B0{Base copy known?<br/>fromServer = last pushed}
  B0 -->|no - today| X[Fallback: tonight's notice +<br/>list lost spends, 'Add both back']
  B0 -->|yes| M[Three-way merge: base / this phone / cloud]
  M --> T[Spends: keep adds from both sides,<br/>delete only if it was in base]
  M --> PL[Plan fields: one-side change wins;<br/>both changed -> cloud + clash]
  M --> BK[Bank rows: matched beats new,<br/>repair txnId-bankId links]
  T & PL & BK --> PU{Push merged copy at cloud version}
  PU -->|ok| G[Green: 'Both phones saved at once. Kept everything.']
  PU -->|409 again| C
  PL -->|clash| K[Amber: 'Kept the other phone's EUR 80 - Use mine']
```
- **shots:**
  - src: shots/built-quick-add.jpg | caption: Before (tonight's build): the honest amber notice says changes weren't kept, but they're still gone.
  - src: shots/after-sync-merge.jpg | caption: After (concept): green "Both phones saved at once. Kept everything." listing this phone's €4,20 and the other phone's €63,40, with one clash line for Clothing and "Use mine".
- **proposal:** First, a small separate commit: set `fromServer.current = sent` after a successful push so the base copy is right. Then, on a 409 or a dirty refresh, merge base, local and cloud inside the decrypted data (the server still only sees ciphertext), push the result, and ask only on a real same-field clash. Proposal PR for the owner's review, never auto-merged, because it's the sync path.
- **evidence:**
  - `src/lib/store.tsx:409-411` (on `dream/2026-11-28-proposals`): on a 409 the whole local copy is replaced via `applyServer` (deep-sleep-2 check 1)
  - `src/lib/store.tsx:404-408`: a successful push doesn't update `fromServer` (`:379`, set only in `applyServer` `:390-391`), so no reliable base exists yet
  - deep-sleep-2 verdict 1: deletes leave no trace (`store.tsx:173-174`), so a plain union would bring deleted spends back; bank rows change in place (`:180-183`, `:209`, `:213`, `:225`)

### Item 3
- **kind:** idea
- **title:** Save a locked backup straight to iCloud or Drive
- **why:** the reminder now reaches your phone, but on a phone the file lands in Downloads, where it gets lost or wiped with the browser, and it isn't encrypted.
- **impact:** 4
- **effort:** 2
- **research:**
  - name: Bitwarden encrypted exports | url: https://bitwarden.com/help/encrypted-export/ | how: a password-protected export can live anywhere without exposing the vault.
  - name: Bitwarden blog: flexible encrypted vault exports | url: https://bitwarden.com/blog/flexible-encrypted-vault-exports/ | how: the password option opens without the original account, which matters when the account is what you lost.
  - name: web.dev: how to share files | url: https://web.dev/patterns/files/share-files | how: share a generated file through the system share sheet, with `canShare` to fall back to download.
  - name: MDN: Navigator.share() | url: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share | how: works in Safari on iOS and Chrome on Android, which covers both phones.
- **diagram:**
```mermaid
flowchart TD
  N[Backup nudge or Settings] --> L{Lock with a password?<br/>on by default in cloud mode}
  L -->|yes| E[deriveKey + encrypt -> locked file]
  L -->|no| J[Plain JSON - for spreadsheets]
  E & J --> CS{canShare files?}
  CS -->|yes - phones| SH[Share sheet: Files / iCloud Drive / Drive / Messages]
  CS -->|no - desktop| DL[Download]
  SH -->|shared| MK[markExported]
  SH -->|cancelled - AbortError| NO[Clock not reset]
  DL --> MK
  MK --> ST['Last backup on this phone: 28 Oct · locked']
  IM[Import] --> EN{Locked file?} -->|yes| PW[Ask file password -> unlock -> import]
```
- **shots:**
  - src: shots/before-settings-data.jpg | caption: Before: Settings › Your data, "Export JSON" and "the file isn't encrypted".
  - src: shots/after-backup-share.jpg | caption: After (concept): "Lock the file with a password" ticked, a password field with an honest warning, "Save a backup…", and the phone's share sheet (an impression of OS chrome, not app UI).
- **proposal:** Export offers to lock the file with its own password (same `deriveKey`/`encrypt` as the vault), then opens the share sheet on phones so the file goes to iCloud Drive, Drive or the partner, with download as the fallback. The backup clock resets only once sharing succeeds, and Import recognises a locked file and asks for its password.
- **evidence:**
  - `src/lib/importExport.ts:7-15`: export is a plain anchor download of `application/json`
  - `src/pages/SettingsPage.tsx:129,149`: "Export an unencrypted copy" and "the file isn't encrypted"
  - deep-sleep-2 verdicts 2 and 3: `encrypt` takes any `VaultKey` and `deriveKey(password)` makes one (`crypto.ts:46-70`); both export buttons run from a click, so `share()` is allowed; Chromium refuses `application/json` files, so guard with `canShare` and try `text/plain`
