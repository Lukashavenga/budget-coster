# Deep sleep 2026-11-29, round 2 (test the dreams)

Input: `rem-1.md` (12 ideas). Checked against `dream/2026-11-29` (code = `main` at `78ed546`). Scratch scripts ran `parseBankCsv`, `cycleRange`/`monthKeyForDate` and `parseGroceryList` (bundled with esbuild; scripts in the session scratchpad, not the repo). App ran with `npm run dev` (local-only), sample data only.

Verdicts: **9 confirmed, 3 partly true, 0 wrong.**

## 1. Read ING exports correctly: CONFIRMED (worst finding of the night)
- Evidence: a synthetic ING CSV (`"Datum","Naam / Omschrijving","Rekening","Tegenrekening","Code","Af Bij","Bedrag (EUR)","Mutatiesoort","Mededelingen"`-style header, comma and semicolon variants) through `parseBankCsv`: bank `csv`, nothing skipped, **every row positive** (AH −23,45 → +23,45; rent −1.200 → +1.200), and **payee = the Mededelingen text** ("Pasvolgnr: 001 03-11-2026 18:12…", "Naam: Huurder Woningen Omschrijving: …"). In the UI the November header reads `4 · +€4.786 · −€0` (shot `before-review-ing-import.jpg`).
- Where: `bankParse.ts:77-84` `col()` matches whole header names only, so `naam / omschrijving` misses `'Naam'` (`:106`) and `payee` falls back to `iDesc` = Mededelingen (`:107`, `:133`). Nothing reads `Af Bij` (no match in `src/`). Date (`20261103`, `:60`) and amount column (`Bedrag (EUR)`, `:95`) are found, which is why it "works".
- Knock-on: positive rows go down the income branch of `suggest` (`bankMatch.ts:138-155`): mostly no suggestion, or a `refund` guess. Accepting one onto a spending line stores **negative spending** (`bankMatch.ts:192`), so it lowers the month's actuals instead of raising them.
- Change: an ING branch keyed on an `Af Bij` header: sign from it (`Af` = out), name from `Naam / Omschrijving`, note from `Mededelingen`; optionally `Saldo na mutatie` for idea 9. Generic guard: an import with zero negative rows stops and asks. Copy at `:97` and Review's empty state (`ReviewPage.tsx:173`, Revolut only) should name ING.
- Could break: row ids hash the signed amount and payee (`bankParse.ts:139-144`), so anyone who already imported ING files gets new ids and duplicates on re-import; needs an "old ING id" fallback or a note. bunq/Revolut detection is untouched if the branch keys on `Af Bij`.
- Caveat: the ING header used is the long-standing documented layout, written from knowledge; it was not checked against a downloaded sample tonight. Rabobank and ABN AMRO layouts were not checked at all.

## 2. Payday that knows about weekends: CONFIRMED
- Evidence (payday 25, `monthKeyForDate`): 25 Jan 2026 is a Sunday, salary on Fri 23 Jan → filed in **2026-01** (the old month); same for 25 Apr 2026 (Sat, salary 24th → 2026-04), 25 Jul 2026, 25 Oct 2026, 25 Apr 2027, 25 Sep 2027. `cycleRange('2026-11', 25)` = 25 Oct → 24 Nov regardless of weekday.
- Where (REM line numbers were a little off): `cycle.ts:31-33` `paydayIn` (clamps only to month length), `:35-49` `cycleRange`, `:51-56` `monthKeyForDate`; used by `bankMatch.ts:127` (`suggest`) and `:188` (`acceptItem`). Setting: Settings → Payday, "Salary arrives on day" (shot `before-settings-payday.jpg`).
- Change: safe version = a `paydayIn` that steps back to Friday when the date is Sat/Sun, behind a setting; it then flows through both functions and the "24 NOV – 23 DEC · DAY 6/30" header.
- Could break: existing txns are safe (each `Txn` stores its own `month`, `types.ts:43`), but cycle labels and day counts of past months would shift when the setting is turned on. Bold variant (salary row sets the start) makes `cycleRange` depend on data, not just settings: much bigger.

## 3. "This month and the ones after" for amounts: CONFIRMED
- Where: `updateLine` / `updateIncomeSource` touch one month (`store.tsx:96-97`, `:126-129`). Dispatches: plan `BudgetTable.tsx:342`, line name `:320`, savings toggle `:285-289` (comment "This month only"), income `:200` and `BudgetPage.tsx:172`, Groceries "Use as plan" `GroceriesPage.tsx:141-147` (its confirm says "Other lines and months stay as they are").
- Group settings already work "from this month on" (`*From` actions, `store.tsx:136-170`; Settings copy "apply from December 2026 onwards"). Group rename is everywhere, but line rename is this month only: inconsistent.
- Nuance: months not yet created inherit the latest plan through `planForMonth`/`previousPlanKey` (`bankMatch.ts:122-124`) and `createMonth` cloning, so the pain is only when a later month already exists (e.g. after "Copy to January", shot `before-budget.jpg`).
- Change: `updateLineFrom` / `updateIncomeSourceFrom` via the existing `mapMonths`, plus the inline choice. Could break: little; partner auto-source is worked out at render time (`calc.ts:100`), so no sync needed.

## 4. Dutch money calendar (planned steps): CONFIRMED (gap, not a bug)
- Where: `Line` has only `plan` (`types.ts:10-21`); `createMonth`/`copyMonth` clone the plan unchanged (`store.tsx:102-111`). Budget empty state `BudgetPage.tsx:133-160`.
- Change: optional `steps: {from: MonthKey; plan: number}[]` on `Line`, applied by `clonePlan`. Could break: a new field in the encrypted budget, so `normalizeData`/`migrate.ts` and sync merge must accept it; older app versions on the partner's phone would drop it on save. Additive, but it is a data-shape change: keep it a proposal, not auto-merge.

## 5. Savings pot with a balance: CONFIRMED
- Where: `fromSavings` (`types.ts:16-20`), per-group sums `calc.ts:118-120`, totals `calc.ts:130`, "Paid from savings" row `BudgetTable.tsx:109-117` (shot `before-budget-paid-from-savings.jpg`: plan €130 under "Total from salary", no balance anywhere). Seed savings line `seed.ts:35`. No balance concept in `types.ts`.
- Change: a starting balance in settings plus a running sum across months. Could break: summing across months means deciding what counts (planned vs confirmed); needs the same new-field care as idea 4.

## 6. Eigen risico meter: PARTLY TRUE
- Wrong detail: the seed does have a Health group with "Health insurance" €150 and Gym (`seed.ts:37-40`), and insurers map to `medical` (`bankMatch.ts:104`). REM said there was no health line.
- True part: nothing tracks the deductible; `guidelines.ts` holds sourced Nibud figures only. Household adults already exist (`settings.household.adults`), so "per adult" is possible. Small, seasonal; needs a dated source like `guidelines.ts:8`.

## 7. Blur when leaving the app: CONFIRMED (code), UNVERIFIED (iOS effect)
- Where: `privacy.tsx:32-44` sets `data-hide-in/out` from state and stores it in `localStorage` (`coster.privacy`); no `visibilitychange`/`pagehide` anywhere in `src/`. On phones the switches are the "In / Out" buttons in the top bar, not a sidebar (shot `before-budget-hide-figures.jpg`).
- Change: a separate, unsaved attribute set on `visibilitychange` → hidden. Could break: if it reuses the saved state it would persist "hidden" after return. Whether iOS snapshots after the event in a home-screen web app can't be tested headless. "Hold to peek" clashes with tap-to-edit on amounts (`InlineEdit.tsx`).

## 8. Start from your bank: PARTLY TRUE
- Wrong detail: Create doesn't offer sample-or-blank. A new account always starts on the sample (`UnlockPage.tsx:180-181` "Start with the sample budget" only appears next to a local budget; `source='fresh'` → `primeLocal(…, null)` → `seedData()`, `store.tsx:317,327`). Blank exists only in Settings reset (`SettingsPage.tsx:48-52,157`) and an empty month's "Start blank" (`BudgetPage.tsx:159`). `UnlockPage.tsx:44-47` is the error box.
- True part: no bank-first start. Constraint: `suggest` returns nothing without a plan (`bankMatch.ts:129`), so it would need a skeleton plan first, and it depends on idea 1 (an ING household would build a budget from all-positive rows).

## 9. "This month is accounted for": CONFIRMED (gap)
- Where: Review tabs To review / Done / Transfers & ignored (`ReviewPage.tsx:12,161-166`); nothing lists quick adds without `bankId` (`types.ts:53`; REM said `:49`). Revolut `Balance` appears only in the comment `bankParse.ts:9` and is never read; ING's `Saldo na mutatie` likewise.
- Change: per-month footer computed from `txns` without `bankId` plus optional balance. Could break: reading Balance changes nothing stored unless added to `BankTxn`.

## 10. Help choosing the passphrase: CONFIRMED (mostly)
- Where: `UnlockPage.tsx:18` `MIN = 10`; hint only in the error at `:151`; fields `:185-188`. Already there: "store it in a password manager" (`:167`) and `autoComplete="new-password"`. Missing: a suggest button and strength line.
- Could break: a word list adds bundle weight (EFF long list ≈ 60 KB raw); must use `crypto.getRandomValues`. Not shot: `npm run dev` is local-only with no sign-in, so this screen can't be reached.

## 11. Paste any grocery list: CONFIRMED
- Evidence (`parseGroceryList`): "2x Melk 1,29", "Bananen 2,29", "Kaas" and even "Melk; 1,29" are skipped ("Melk; 1,29" reads 1,29 as qty, no price). Only "Melk; 2; 1,29" and tab rows are kept. Shot `before-groceries-paste-loose-list.jpg`: "Added 1 item. Skipped 4 lines without a valid price".
- Where: `GroceriesPage.tsx:16-43`, message `:122-128`, paste block `:218-221`.
- Could break: "last number = price" misreads names with numbers, e.g. the placeholder's "Chicken breast 800 g" would get price 800. Bold variant (Checkjebon lookup) sends list contents to a third party, against the app's encrypt-everything stance: needs the owner's call.

## 12. In het Nederlands: CONFIRMED
- Where: `index.html:2` `lang="en"`; `cycle.ts:3-5` English month/day arrays; `format.ts:1-2` already `nl-NL`. Copy spread over every page. Large effort; month names via `Intl.DateTimeFormat('nl-NL')` is the cheap first step (also touches `SHORT`, used in headers like "24 NOV – 23 DEC").

## Small things
- `bankParse.ts:97` error names only bunq and Revolut: confirmed. Review's empty state (`ReviewPage.tsx:173`) explains only Revolut.
- `eatingout` special case is at `insights.ts:48,70,72` (REM said 63/78): confirmed otherwise.
- New: `new Date(row.date)` on a `YYYY-MM-DD` string parses as UTC (`bankMatch.ts:127,188`); fine in the Netherlands, off by a day west of UTC. Note only.

## Ranking for REM 2
1 (silent wrong data, small, contained to `bankParse.ts`), then 3 (pattern already exists for groups), then 2 (small, but changes past cycle labels). 8 depends on 1.

## Shots (`shots/`, 390x844, JPEG q70, all under 40 KB)
- `before-budget.jpg`: Budget, December 2026, sample data; "Copy to January" and cycle header "24 NOV – 23 DEC · DAY 6/30".
- `before-budget-edit-rent-plan.jpg`: Rent plan in edit mode; nothing offers "this and later months".
- `before-budget-paid-from-savings.jpg`: Insurance marked paid from savings; a €130 "Paid from savings" row, no pot balance.
- `before-budget-hide-figures.jpg`: both In/Out hide switches on (top bar on phones); figures blurred.
- `before-review-empty.jpg`: Review empty state; copy explains Revolut only.
- `before-review-ing-import.jpg`: synthetic ING CSV imported; all 4 rows positive (+€4.786 · −€0), payees are Mededelingen text.
- `before-settings-payday.jpg`: Payday setting "Salary arrives on day 24"; no weekend option.
- `before-groceries-paste-loose-list.jpg`: loose list pasted; 1 added, 4 skipped.
- Not shot: Create/passphrase screen (ideas 8, 10), which needs the API and sign-in that `npm run dev` doesn't have.
