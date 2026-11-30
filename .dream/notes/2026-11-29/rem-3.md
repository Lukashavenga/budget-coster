# REM 2026-11-29, pass 3 (storyboard)

Read: `.dream/config.md`; tonight's `decisions.md` (empty), `deep-sleep-1/2/3.md`, `rem-1.md`, `rem-2.md`, `mockups/` and the list of `shots/`; commit `35f3500` on `dream/2026-11-29-proposals` (`src/lib/bankParse.ts`, `src/pages/ReviewPage.tsx`, `src/lib/store.tsx` as of that commit); the journal `nights` for 2026-11-26/27/28 (as data). No decisions exist, so nothing is dropped or parked by the user.

Already storyboarded on earlier nights, not repeated: Cloudflare Access for previews, plaintext purge deadline, `CLAUDE.md` index (11-26); backup reminder, phone tab bar, partner login (11-27); Quick add notices, sync merge, locked backup to iCloud/Drive (11-28). None of tonight's items overlap.

Dropped from the morning: **B, weekend payday**. Deep sleep 3 didn't attempt it: about 20 call sites in 9 files, and one missed site would file rows into different months on different screens. It stays alive for a later night, off by default, as its own proposal. D (grocery paste) and the rest of rem-1 have evidence but rank below the three below.

Ranking (user impact against effort): the ING fix stops money landing on the wrong side, and costs one small review. The "you" item has to come before anyone re-imports an ING file, or the fix creates duplicates. Edit-forward removes repeated typing, but nothing is wrong today, and it isn't built.

---

## 1. ING exports now read the right way round (pr)

- **Kind:** pr. Built tonight, commit `35f3500` "Read ING's Af/Bij column when importing" on `dream/2026-11-29-proposals`. It will be in the morning proposals PR (number to be filled in at waking up).
- **Why it matters:** an ING file used to "import" with every payment as money in and the bank's note as the shop name. It looked fine, so the month's numbers were quietly wrong.
- **Impact 5 · Effort 1** (2 files, +21 / −5; check command passed; bunq, Revolut and generic CSV output byte-identical to before).

**Research cards**
- [Yuki: ING bank export files](https://support.yuki.nl/en/support/solutions/articles/80000787467-ing-bank-export-files): a Dutch bookkeeping app treats ING's CSV as its own format, not a generic one.
- [Odoo Community: ING (NL) bank statements import](https://odoo-community.org/shop/ing-nl-bank-statements-import-105): a dedicated ING parser module, so the generic path isn't enough elsewhere either.
- [YNAB: File-based import](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo.md): shows the rows before they commit, so a wrong sign is caught before it's saved. Our cheaper version is the "every row is money in" question.

**Diagram**
```
flowchart TD
  F[Pick bank CSV in Review] --> H{Header}
  H -->|Started Date + State| RV[Revolut, unchanged]
  H -->|Af Bij present - NEW| ING[ING: sign from Af Bij, Af = out<br/>name from Naam / Omschrijving<br/>note from Mededelingen]
  H -->|Interest Date / Counterparty + Name| BQ[bunq, unchanged]
  H -->|anything else| GEN[Generic CSV]
  ING --> N1[Notice: read as an ING export]
  GEN --> G{3+ rows and no money out? - NEW}
  G -->|no| ADD[Add rows, find transfers + noise]
  G -->|yes| Q[Every row is money in. Import anyway?]
  Q -->|Cancel| X[Nothing added: file not imported]
  Q -->|Import anyway| ADD
  N1 --> ADD
  RV --> ADD
  BQ --> ADD
  ADD --> SUG[Spending rows get spending suggestions]
```

**Shots**
- Before: `shots/before-review-ing-import.jpg`: the same ING file, all 4 rows positive (`+€4.786 · −€0`), payees are Mededelingen text.
- Concept: `shots/concept-ing-import.jpg`: "read as an ING export", right signs and names, suggestions filled (illustrative), and the any-bank question below.
- After: `shots/after-review-ing-import.jpg`: built version, "ing.csv: 4 new · read as an ING export", header `4 · +€3.500 · −€1.286`. Suggestions are empty only because the sample budget has no plan for November 2026 (the file's month), not a regression.

**Proposal.** Merge the ING branch: the parser spots ING by its `Af Bij` column and takes the sign and name from the right columns. Any other unknown CSV with no money out asks before importing. Review's empty state and the error message now name ING.

**Evidence**
- Bug: `deep-sleep-2.md` §1, a synthetic ING CSV through `parseBankCsv` gave every row positive with the Mededelingen as payee; `bankParse.ts:77-84,106-107` on `main` (exact header match, nothing reads `Af Bij`); accepting a positive row onto a spending line stores negative spending (`bankMatch.ts:192`).
- Fix: `35f3500`, `src/lib/bankParse.ts:95-98` (detect ING), `:112` (`Naam / Omschrijving`), `:128` (sign from `Af Bij`), `:159` (`allIn`); `src/pages/ReviewPage.tsx:91-93` (the question), `:98` (notice), `:177` (empty-state copy).
- Tests: `deep-sleep-3.md` "How it was tested".
- Caveats for the PR: the ING layout comes from documentation, not a real download (see item 2). Rabobank and ABN AMRO aren't checked, and the guard covers them. `Mutatiesoort` isn't read.

---

## 2. Before your next ING import: check one file, then clear the old ING rows (you)

- **Kind:** you. Only the owner has a real ING export and real imported rows. Tonight's work never touches user data.
- **Why it matters:** if you've already imported ING files, those rows went in backwards. With item 1 merged, re-importing the same file adds every row again, the right way round, next to the old wrong ones. Spending then counts twice in different directions until the old rows are cleared by hand.
- **Impact 4 · Effort 1** (about 5 minutes, and only if you've imported ING before; skip step 3 if you haven't).

**Is the risk real?** Yes, and it's confirmed in code. Row ids hash `bank|account|date|signed amount|payee|description` (`35f3500`, `bankParse.ts:146,151`). For ING, three of those change: `csv` becomes `ing`, the sign flips, and the payee changes from the Mededelingen to the name. So the ids change too, and `bankAdd` treats every row as new (`store.tsx:175-178`, it only skips known ids). bunq, Revolut and generic CSV ids are unchanged (`deep-sleep-3.md`).

**Research cards**
- [YNAB: File-based import](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo.md): YNAB's own advice for file import is to check the first file closely, because a wrong mapping repeats on every row.
- [Yuki: ING bank export files](https://support.yuki.nl/en/support/solutions/articles/80000787467-ing-bank-export-files): which ING export to pick, a quick way to confirm the comma or semicolon CSV you download is the one the parser expects.

**Diagram**
```
flowchart TD
  A[Download one ING CSV from Mijn ING] --> B{First line has Af Bij<br/>and Naam / Omschrijving?}
  B -->|no| R[Tell Claude the header line, no amounts or names<br/>leave the PR open]
  B -->|yes| C{Imported ING files before?}
  C -->|no| M[Merge the PR, import as usual]
  C -->|yes| E[Settings: Export JSON backup]
  E --> D[Review > Done: Undo each old ING row<br/>+ amount, payee like Pasvolgnr / Naam: ...]
  D --> I[Review > To review: tap x Ignore on each old ING row]
  I --> M2[Merge the PR, re-import the ING file]
  M2 --> V[Header shows money out again: - total not €0]
```

**Steps**
1. **Check one real file.** In Mijn ING, download your transactions as a CSV. Open it in a text editor, not the app, and look only at the first line. It should contain `Af Bij` and `Naam / Omschrijving`. If it does, the fix will switch on. If it doesn't, leave the PR open and send Claude that header line only, with no amounts, names or IBANs.
2. **Back up.** Settings → **Export JSON**, so there's a copy from before you change anything.
3. **Only if you've imported ING files before**, clear the old wrong rows in Review. They're easy to spot: a `+` amount on things you paid for, and a payee like "Pasvolgnr: …" or "Naam: … Omschrijving: …" (see `shots/before-review-ing-import.jpg`).
   - **Done** tab: tap **Undo** on each old ING row. A spend the app added from the bank is removed, and a spend you logged by hand gets its own amount back and stays (`store.tsx:217-226`). The row moves back to To review.
   - **To review** tab: tap **×** (Ignore) on each old ING row, including the ones you just undid. Ignored rows stay under "Transfers & ignored" and no longer count. Nothing is deleted.
4. **Merge the PR, then re-import** the ING file. The notice should say "read as an ING export", and the month header should show money going out again, not `−€0`.

**Shots**
- `shots/before-review-ing-import.jpg`: what an old, wrong ING import looks like, so you know which rows to clear.
- `shots/after-review-ing-import.jpg`: what the same file looks like after the fix.

**Proposal.** Check one real ING header before merging, back up, then Undo and Ignore any earlier ING rows by hand before re-importing. Claude doesn't write code that removes your rows. If this turns out to affect many rows, a later night can propose an import that recognises old ING ids and replaces unconfirmed ones, for you to review.

**Evidence**
- Id hashing: `35f3500`, `src/lib/bankParse.ts:146,151`. Only unknown ids are added: `src/lib/store.tsx:175-178`.
- Undo and Ignore are what exist today: `src/pages/ReviewPage.tsx:238-239` (×, `bankStatus` ignored), `:242` (Undo, `bankUndo`); `src/lib/store.tsx:180-182` (status never changes a matched row, which is why you Undo first), `:217-226`.
- Layout unverified: `deep-sleep-2.md` §1 caveat and `deep-sleep-3.md` risk 1. Duplicates: `deep-sleep-3.md` risk 2.

---

## 3. "Only December · December and later" after changing a plan amount (idea)

- **Kind:** idea. Not built; next night's candidate.
- **Why it matters:** in the spreadsheet you dragged Rent to the right. Here, once January exists, raising Rent in December leaves January on the old figure, and you have to remember to open every later month.
- **Impact 3 · Effort 2** (about 60 lines in `store.tsx` and `BudgetTable.tsx`. It reuses the existing `mapMonths` / `*From` pattern, with no new data fields).

**Research cards**
- [Google Calendar: changes to "all following" behaviour](https://developers.googleblog.com/changes-to-all-following-behavior-in-google-calendar/): "this event / this and following" is the choice people already know for editing a repeating thing.
- [YNAB: Creating a plan template](https://support.ynab.com/en_us/creating-a-plan-template-ByZJZx_R9.md): a plan applied to future months instead of being re-typed.

**Diagram**
```
flowchart TD
  E[Edit Rent plan in December, Enter] --> U[updateLine: December only, as today]
  U --> L{Any later month with this line?}
  L -->|no - most of the time| DONE[Nothing more]
  L -->|yes| S[Strip under the row:<br/>Only December - selected / December and later]
  S -->|Only December, tap away| DONE
  S -->|December and later| F[updateLineFrom: every month from December<br/>with the same line gets the new plan]
  F --> T[Quiet: Updated 2 months]
```

**Shots**
- Before: `shots/before-budget.jpg`: December with "Copy to January", the moment a later month starts to exist.
- Before: `shots/before-budget-edit-rent-plan.jpg`: Rent in edit mode at 1200, with no choice of which months.
- Concept: `shots/concept-edit-forward.jpg`: Rent saved at €1.253, with the strip offering "Only December" (selected) and "December and later".

**Proposal.** After a plan edit, and only when a later month already has that line, show a small strip under the row: Only December (already done) / December and later. That second option calls a new `updateLineFrom` built like `updateGroupFrom`. Income amounts follow in the same PR or the next one. The past never changes.

**Evidence**
- `deep-sleep-2.md` §3: `updateLine` / `updateIncomeSource` touch one month (`store.tsx:96-97,126-129`); plan save `BudgetTable.tsx:342`; the savings toggle's "This month only" comment `BudgetTable.tsx:285-289`; group settings already apply "from this month on" (`store.tsx:136-170`).
- Months not created yet already inherit the latest plan (`bankMatch.ts:122-124`, `createMonth` cloning), so the strip only appears when it's needed.

---

## Storyboard

| # | Kind | Title | Why (one line) | Impact | Effort | Research | Diagram | Shots | Proposal | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | pr | ING exports now read the right way round | ING files imported every payment as money in, under the bank's note, and looked fine | 5 | 1 | Yuki ING export files; Odoo ING import; YNAB file import | §1 flowchart | before `shots/before-review-ing-import.jpg` (all +, Mededelingen payees) · concept `shots/concept-ing-import.jpg` (signs, names, guard) · after `shots/after-review-ing-import.jpg` (built: `+€3.500 · −€1.286`) | Detect ING by `Af Bij`, sign and name from the right columns; ask before importing any CSV with no money out; copy names ING | `35f3500` `bankParse.ts:95-98,112,128,159`, `ReviewPage.tsx:91-98,177`; DS2 §1; DS3 tests. PR number: fill in at waking up |
| 2 | you | Before your next ING import: check one file, then clear the old ING rows | Re-importing an earlier ING file after the fix adds every row again next to the old backwards ones | 4 | 1 | YNAB file import; Yuki ING export files | §2 flowchart | `shots/before-review-ing-import.jpg` (how old wrong rows look) · `shots/after-review-ing-import.jpg` (after the fix) | Check the header has `Af Bij` + `Naam / Omschrijving`; Settings → Export JSON; Review → Done: Undo, then To review: × Ignore each old ING row; merge, re-import | Ids hash bank+sign+payee `35f3500` `bankParse.ts:146,151`; `store.tsx:175-178,180-182,217-226`; `ReviewPage.tsx:238-242`; DS3 risks 1-2 |
| 3 | idea | "Only December · December and later" after changing a plan amount | Raising Rent leaves already-created later months on the old figure | 3 | 2 | Google Calendar "all following"; YNAB plan template | §3 flowchart | before `shots/before-budget.jpg` · before `shots/before-budget-edit-rent-plan.jpg` · concept `shots/concept-edit-forward.jpg` | Strip after a plan edit when a later month has the line; `updateLineFrom` via `mapMonths`; income next | DS2 §3: `store.tsx:96-97,126-129,136-170`, `BudgetTable.tsx:285-289,342` |
