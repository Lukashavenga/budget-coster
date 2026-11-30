# REM 2026-11-29, pass 2 (reimagine)

Read: `.dream/config.md`, tonight's `decisions.md` (empty), `deep-sleep-1.md`, `rem-1.md`, `deep-sleep-2.md` and its eight before shots, the journal `nights` for 2026-11-26/27/28 (as data), last night's `rem-2.md` and mockups for format, and the code the four ideas touch: `src/lib/bankParse.ts`, `src/lib/cycle.ts`, `src/lib/store.tsx:51-135`, `src/lib/types.ts:89-96`, `src/lib/migrate.ts:60`, `src/pages/ReviewPage.tsx:14-23,85-112,165-245`, `src/components/BudgetTable.tsx:336-345`, `src/pages/GroceriesPage.tsx:14-45`, `src/styles.css`. Dream Journal `decisions` is empty, so nothing is dropped or parked for "later".

Deep sleep 2 proved none of rem-1's 12 ideas wrong (9 confirmed, 3 partly true), so nothing is dropped. The two partly true ones are sharpened, not carried here: 6 (eigen risico) is small and seasonal; 8 (start from your bank) is not chosen because it **depends on A** (an ING household would build its first budget from all-positive rows) and is too big for one night. 7 (blur on leaving) can't be verified headless on iOS, so it waits.

## The four I'd take forward
| Rank | Idea | From rem-1 | DS2 verdict | First build | Build tonight? |
| --- | --- | --- | --- | --- | --- |
| **A** | Read ING exports correctly, and stop when a file has no money out | 1 | Confirmed, worst finding | `bankParse.ts` + `ReviewPage.tsx`, ~35 lines | **Yes, recommended** |
| B | A payday that knows about weekends | 2 | Confirmed | `cycle.ts`, `types.ts`, `SettingsPage.tsx` + ~9 one-line call sites, ~45 lines | Possible, second choice |
| C | "Only December · December and later" after a plan edit | 3 | Confirmed | `store.tsx` + `BudgetTable.tsx` (+ `BudgetPage.tsx` income), ~60 lines | Next night |
| D | Paste any grocery list | 11 | Confirmed | `GroceriesPage.tsx` (`parseGroceryList` + message), ~30 lines | Small, but low stakes |

Why this order: A and B both put money in the wrong place **silently**, which is the worst thing a budget can do. A is worse per occurrence (every row of an ING file has the wrong sign, and accepting one stores negative spending, `bankMatch.ts:192`) and is contained to one parser, so it is the easiest to review over coffee. B hits every household with a payday after the 1st in 7–8 of every 24 months (payday 24: Jan, May, Oct 2026, Jan, Apr, Jul, Oct 2027; payday 25: Jan, Apr, Jul, Oct 2026, Apr, Jul, Sep, Dec 2027), but each time only for the salary row and a day or two of spends, and it shifts past cycle labels. C removes repeated typing rather than wrong data. D is a nice small delight.

Mockups reuse the tokens, fonts and components from `src/styles.css` (`--bg #050807`, `--ink #e8ece9`, `--amber #e0a458`, `--accent-strong #6fbf92`, Instrument Serif / Geist / Geist Mono / Bricolage Grotesque, `.glass`, `.btn`, `.rm-*` review rows, `.toggle`) and the copy and sample figures from the before shots. Sources: `mockups/concept-*.html` with shared `mockups/base.css.txt`, rendered by `mockups/render.cjs` (same approach as 2026-11-27: base CSS inlined, local OFL font copies injected, Instrument Sans standing in for Geist). All four JPEGs are 390x844, q70, 29–41 KB.

---

## A. Read ING exports correctly, and stop when a file has no money out

**Why it matters.** ING is the biggest retail bank in the Netherlands. Today an ING CSV "imports" fine but every row is money in, under the Mededelingen text instead of the shop's name (DS2: AH −23,45 → +23,45, rent −1.200 → +1.200; Review header `+€4.786 · −€0`). It looks like it worked, so nobody notices until the month's numbers are off, and accepting a row onto a spending line *lowers* spending.

**The improved experience**
1. The person taps **Import bank export…** and picks `ing.csv` (comma or semicolon variant).
2. The parser spots ING by its `Af Bij` header. It takes the sign from that column (`Af` = out, `Bij` = in), the name from `Naam / Omschrijving`, the counterparty from `Tegenrekening`, the note from `Mededelingen`, and (optionally) `Mutatiesoort` as the row's kind.
3. The notice says what it understood: **"ing.csv: 4 new · read as an ING export"**. Saying the bank out loud is the check: if it ever says "read as a CSV" for an ING file, the person knows something's off.
4. Rows show as in the concept: `Albert Heijn 1403 −€23,45` with the Mededelingen in small muted type, and the usual suggestions now work, because spending rows go down the spending branch of `suggest` (`bankMatch.ts:138-155`) instead of the income one. Header: `4 · +€3.500 · −€1.286`.
5. **Any other bank** (generic `csv` path): if a file with 3 or more rows has no negative amount at all, Review stops before adding anything: *"Every row in export.csv is money in. Some banks keep the sign in a separate column. Import anyway?"* Cancel leaves nothing behind. This catches Rabobank/ABN AMRO/other layouts nobody has checked yet.
6. The error at `bankParse.ts:97` and Review's empty state (`ReviewPage.tsx:173`) name ING next to bunq and Revolut.

Borrowed: Dutch bookkeeping tools treat ING's CSV as its own format, not a generic one (Yuki, Odoo ING module, rem-1); YNAB's file import shows a preview so a wrong sign is visible before it's saved. Left out: a full column-mapping screen like YNAB's. Too heavy for a phone and unnecessary once the three banks a Dutch household uses are recognised. The "no money out" guard gets most of the safety for one `confirm`.

```mermaid
flowchart TD
  F[Pick bank CSV in Review] --> H{Header}
  H -->|Started Date + State| RV[Revolut path, unchanged]
  H -->|Interest Date / Counterparty+Name| BQ[bunq path, unchanged]
  H -->|Af Bij present - NEW| ING[ING path]
  H -->|anything else| GEN[Generic csv path]
  ING --> S[Sign from Af Bij: Af = out<br/>Name from 'Naam / Omschrijving'<br/>Note from Mededelingen]
  S --> N1[Notice: read as an ING export]
  GEN --> G{3+ rows and no negative amount? - NEW}
  G -->|no| ADD[Add rows, detect transfers + noise]
  G -->|yes| Q[Confirm: every row is money in. Import anyway?]
  Q -->|Cancel| X[Nothing added]
  Q -->|Import anyway| ADD
  N1 --> ADD
  RV --> ADD
  BQ --> ADD
  ADD --> SUG[Suggestions: spending rows get spending lines]
```

**Shots**
- Before: `shots/before-review-ing-import.jpg`: all 4 rows positive (`+€4.786 · −€0`), payees are Mededelingen text, no suggestions.
- Concept: `shots/concept-ing-import.jpg`: "read as an ING export", correct signs and names, suggestions filled (Food / Internet / Rent / Salary are illustrative), and the any-bank guard copy below.

**Smallest first build (coffee-sized, ~35 lines)**
- `src/lib/bankParse.ts`: `isIng = col(header, 'Af Bij') >= 0` before the bunq check (bunq has no such column, so Revolut/bunq detection is untouched); `bank = 'ing'`; name column adds `'Naam / Omschrijving'`; after `parseAmount`, `amount = -Math.abs(amount)` when the `Af Bij` cell is `Af`; account from `Rekening`. Add `allIn: boolean` (rows ≥ 3 and none negative) to `ParseResult`. Error copy at `:97` mentions ING. Update the header comment with the ING layout.
- `src/pages/ReviewPage.tsx`: in `onFiles` (`:90`), if `res.bank === 'csv' && res.allIn`, `window.confirm(...)` and skip the file on cancel; empty-state copy at `:173` names ING.
- Verify: the same synthetic CSV deep sleep 2 used (scratchpad `ing.csv`) through `parseBankCsv` (rows negative except salary; payee = name column), plus a bunq and a Revolut sample to show they're unchanged; check command passes.
- Say in the PR: (1) the ING header is the long-standing documented layout, written from knowledge and not checked against a real download; the branch only switches on when `Af Bij` exists, so a different layout falls back to today's behaviour plus the new guard. (2) Row ids hash bank + signed amount + payee (`bankParse.ts:139-144`), so anyone who already imported ING files gets new ids: old wrong rows stay until removed. Follow-up: compute the old id per ING row and replace unconfirmed old rows on import. (3) Rabobank and ABN AMRO layouts are unchecked; the guard covers them for now.

---

## B. A payday that knows about weekends

**Why it matters.** "Salary on the 24th" really means "on the last working day on or before the 24th". In a weekend month the salary arrives Friday, but the app starts the new month on Saturday or Monday, so the salary and Friday's shopping land in the *old* month (DS2: payday 25 → Sun 25 Jan 2026, salary Fri 23 Jan filed in 2026-01). Each month's "left to spend" and "day N of 30" are then wrong at exactly the moment people look at them most: right after payday.

**The improved experience**
1. Settings › Payday gets one switch under "Salary arrives on day 24": **Paid early when it's a weekend**, with "If the 24th is a Saturday or Sunday, salary comes the Friday before, so the new month starts that Friday."
2. Right under it, a three-row preview replaces the single "This month: 24 Nov – 23 Dec" line: this month, next month and the one after, with the moved date highlighted: **"Fri 22 Jan, the 24th is a Sunday"**. You see the rule working before you trust it.
3. Budget's header ("24 DEC – 21 JAN · DAY 6/29"), the day count, Review's month buckets and new quick adds all follow, because they all go through `cycleRange` / `monthKeyForDate`.
4. Spends already logged keep their month (each `Txn` stores its own `month`, `types.ts:43`). The copy says so, so nobody fears their history will reshuffle.
5. Later, not in the first build: fixed Dutch holidays (25/26 Dec, 1 Jan, 27 Apr). Payday 25 in December 2026 is a Friday *and* Christmas Day, so salary comes Thursday the 24th.

Borrowed: Dutch employers publish pay dates that move with weekends (Radboud, Leiden pages in rem-1); YNAB plans around when money arrives, not a fixed day. Left out, for now: rem-1's bold variant (the confirmed salary row sets the cycle start). It makes `cycleRange` depend on data, not settings, which is much bigger (DS2).

```mermaid
flowchart TD
  SET[Settings: payday 24 + 'Paid early when it's a weekend'] --> P[paydayIn y, m]
  P --> C{Clamped day is Sat or Sun<br/>and rule on and payday > 1?}
  C -->|no| D[Day as today]
  C -->|Sat| F1[Step back 1 day to Friday]
  C -->|Sun| F2[Step back 2 days to Friday]
  D & F1 & F2 --> CR[cycleRange: start = payday of prev month,<br/>end = day before this month's payday]
  D & F1 & F2 --> MK[monthKeyForDate: on/after payday -> next month]
  CR --> UI1[Budget header + day N of M + insights]
  MK --> UI2[Review buckets, suggest/accept, Quick add month]
  SET --> PV[Preview: this, next, then; moved date highlighted]
  OLD[(Txns already logged)] -.keep their stored month.-> UI1
```

**Shots**
- Before: `shots/before-settings-payday.jpg`: "Salary arrives on day 24", one "This month" line, no weekend option.
- Concept: `shots/concept-weekend-payday.jpg`: the switch on, preview showing January 2027 as 24 Dec – 21 Jan because 24 Jan 2027 is a Sunday (dates checked with `Date`).

**Smallest first build (~45 lines, 7–8 files, each change small)**
- `src/lib/types.ts`: `Settings.paydayWeekend?: boolean` (missing = off, so nothing moves for anyone until they turn it on). `migrate.ts:60` passes `settings` through untouched, so the field survives load and save.
- `src/lib/cycle.ts`: `paydayIn(y, m0, payday, early)` steps a Sat/Sun back to Friday when `early && payday > 1`; `cycleRange`, `monthKeyForDate`, `cycleProgress` take an optional `early = false`.
- Call sites pass `data.settings.paydayWeekend`: `BudgetPage.tsx:19,32,47,53,54`, `bankMatch.ts:127,188`, `insights.ts:85-86`, `GroupsSettings.tsx:16`, `ReviewPage.tsx` (the `planForMonth(monthKeyForDate(…))` call). `seed.ts` and `importExport.ts` stay as they are.
- `src/pages/SettingsPage.tsx`: the switch, plus the preview rows (or just the existing "This month" line, to keep it smaller).
- Verify: script over 2026–2027 for payday 24 and 25 with the rule on: every weekend month starts on a Friday, `monthKeyForDate(Fri)` = new month, and ranges stay contiguous (end of one + 1 day = start of the next). Rule off gives identical output to today.
- Risk to state: turning it on relabels past cycles ("day N of M" and date ranges of old months shift by a day or two); stored txns don't move. A phone still on an older build ignores the field until it reloads (both load the same Cloudflare Pages build, so that's minutes).

---

## C. "Only December · December and later" after a plan edit

**Why it matters.** In the spreadsheet you dragged Rent to the right. Here, after "Copy to January" (shot `before-budget.jpg`), raising Rent in December leaves January on the old figure, and the person has to remember to open every later month. Group settings already work "from this month on" (`*From` actions, `store.tsx:136-170`), so line amounts doing only one month is also inconsistent.

**The improved experience**
1. The person taps Rent's plan, types 1253, presses Enter. It saves for December straight away, exactly as today.
2. **Only if a later month already has this line**, a small strip opens under the row: *"Rent is now €1.253 in December. January 2027 already has a plan (€1.200)."* with two buttons: **Only December** (selected; it's what already happened) and **December and later** ("Dec + Jan → €1.253").
3. Tapping "December and later" applies the value to every later month that has the line, and the strip closes with a quiet "Updated 2 months". Tapping elsewhere or waiting closes it, leaving December-only.
4. When no later month exists (the usual case), nothing appears: later months are created from the latest plan anyway (`planForMonth` / `createMonth` cloning, DS2).
5. Same strip for income amounts (`BudgetPage.tsx:172`) and, in a later pass, the line rename, the savings toggle and Groceries "Use as plan".

Borrowed: Google Calendar's "this event / this and following" is the pattern people already know for editing a repeating thing; here it's offered *after* the save, not as a blocking dialog, so the fast path stays one tap. Left out: an "all months" option. Changing the past would rewrite history, which the app avoids everywhere else ("Earlier months stay as they were").

```mermaid
flowchart TD
  E[Edit Rent plan in December, Enter] --> U[updateLine: December only, as today]
  U --> L{Any later month with this line id?}
  L -->|no - most of the time| DONE[Nothing more]
  L -->|yes| S[Strip under the row:<br/>Only December - selected / December and later]
  S -->|Only December, tap away, or timeout| DONE
  S -->|December and later| F[updateLineFrom: mapMonths k >= December,<br/>same line id gets plan 1253]
  F --> T[Quiet 'Updated 2 months', strip closes]
  T --> SYNC[Normal save + sync]
```

**Shots**
- Before: `shots/before-budget-edit-rent-plan.jpg`: Rent in edit mode at 1200, no scope choice.
- Concept: `shots/concept-edit-forward.jpg`: Rent saved at €1.253 (Housing €1.598, "Salary not yet planned" €639 updated to match), the strip with "Only December" selected and "December and later".

**Smallest first build (~60 lines, 2–3 files)**
- `src/lib/store.tsx`: actions `updateLineFrom { from, lineId, patch }` and `updateIncomeSourceFrom { from, id, patch }`, both `mapMonths(data, k => k >= a.from, …)`, the same shape as `updateGroupFrom`. Line ids carry across months (`clonePlan` copies them, `store.tsx:51-56`).
- `src/components/BudgetTable.tsx`: after the plan `onSave` (`:342`), if `Object.keys(data.months).some(k => k > month && hasLine(k, l.id))`, keep `{lineId, value}` in local state and render the strip under that row. (Needs `data`/later-month info passed in, or a small helper from the store.)
- `src/pages/BudgetPage.tsx:172`: the same for income, or leave income for the follow-up to keep the PR tiny.
- Risk: low. Partner auto-source is worked out at render time (`calc.ts:100`), and the change is an ordinary local edit that syncs like any other.

---

## D. Paste any grocery list

**Why it matters.** The paste box wants `name; qty; unit price; times per week`. A real list from Notes or WhatsApp is mostly skipped (DS2: "2x Melk 1,29", "Bananen 2,29", "Kaas" and "Melk; 1,29" all skipped; "Added 1 item. Skipped 4 lines"), so people type prices in one by one, which is the chore the paste box was meant to save.

**The improved experience**
1. The hint becomes: *"Paste from Notes, WhatsApp or a spreadsheet. '2x' is the quantity, the last price is the unit price. Lines without a price are added so you can fill them in."*
2. The person pastes the same five loose lines. Result: **"Added 5 items. 1 needs a price."**
3. A leading `2x` / `2 x` is the quantity; the last number with a decimal comma/dot or a `€` is the price; `name; price` with two parts is read as name + price. A number followed by `g`, `kg`, `ml`, `l` or `st` stays in the name, so the placeholder's "Chicken breast 800 g" is not priced at €800 (DS2's warning).
4. A line with no price is added with price 0 and an amber **price?** chip in the list; tapping it opens the normal price edit. The weekly total says "+ 1 unpriced".
5. The full `name; qty; price; per week` and tab formats work exactly as today.

Borrowed: people in the Netherlands already copy lists between Notes, WhatsApp and the AH app; the parser should meet the list where it is. Left out: rem-1's bold Checkjebon price lookup. It sends list contents to a third party, against the app's encrypt-everything stance: an owner's call, not a build.

```mermaid
flowchart TD
  P[Paste lines] --> T{Has ; or tab with 3+ parts?}
  T -->|yes| OLD[Today's parser: name; qty; price; per week]
  T -->|no| L[Loose line]
  L --> Q[Leading 2x / 2 x -> qty]
  Q --> U[Strip unit numbers: 800 g, 1 kg, 1,5 l stay in name]
  U --> PR{Last decimal or euro number?}
  PR -->|yes| ADD[Add: name, qty, price]
  PR -->|no| NP[Add with price 0 + amber 'price?' chip]
  OLD -->|valid| ADD
  OLD -->|invalid| SK[Skipped, listed as today]
  ADD & NP --> MSG[Added N items. M need a price.]
```

**Shots**
- Before: `shots/before-groceries-paste-loose-list.jpg`: "Added 1 item. Skipped 4 lines without a valid price".
- Concept: `shots/concept-grocery-paste.jpg`: all 5 lines added, Kaas with "price?", "Chicken breast 800 g" priced €9,49, weekly total €15,65 + 1 unpriced.

**Smallest first build (~30 lines, 1 file)**
- `src/pages/GroceriesPage.tsx`: a loose-line branch in `parseGroceryList` (`:19-44`) when there's no `;`/tab or only two parts; return `unpriced: number`; message at `:122-128` says "Added N items. M need a price."; hint copy in the paste block (`:218-221`). The amber chip in the list can be a second small commit.
- Verify with a script over DS2's lines plus "Chicken breast 800 g; 1; 9,49; 3,25" (old format unchanged) and "Kip 1 kg" (no price → unpriced, not €1).

---

## Recommendation for deep sleep 3

Build **A** tonight. It's the worst confirmed bug (silent wrong signs on the biggest Dutch bank), it fits in one parser plus a `confirm` and two copy lines, and it can be verified headless with the synthetic CSV already in the scratchpad plus bunq/Revolut samples to show nothing else moved. State the three caveats in the PR (layout from knowledge, old ING row ids, Rabo/ABN unchecked). If A finishes early or is blocked, B is the next most reviewable, as long as the rule ships **off by default**.

## For pass 3
- Evidence to cite: DS2 sections 1, 2, 3, 11 (file and line refs above); before and concept shots listed under each idea.
- Not chosen tonight, still alive (no decision recorded): 4 Dutch money calendar (pairs with C), 5 savings pot, 9 "this month is accounted for", 10 passphrase helper (screen not reachable with `npm run dev`), 12 Dutch UI, 6 eigen risico, 7 blur on leaving, 8 start from your bank (after A).
