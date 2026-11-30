# Deep sleep 2026-11-29, round 3 (build)

Input: `rem-2.md` (recommends A, then B if small), `deep-sleep-2.md`, `decisions.md` (no approved items). Built on `dream/2026-11-29-proposals` from `origin/main` `78ed546`. Not pushed.

## Built
**`35f3500` Read ING's Af/Bij column when importing** (idea A; 2 files, +21 / −5)
- `src/lib/bankParse.ts`: ING is recognised by an `Af Bij` header (checked before bunq, after Revolut). Sign comes from that column (`Af` = out, anything else = in), payee from `Naam / Omschrijving` (Mededelingen stays the description), account from `Rekening`, counterparty from `Tegenrekening`. `bank = 'ing'`. New `ParseResult.allIn` (3+ rows, none negative). Header comment shows the ING layout; the "couldn't find columns" error names ING.
- `src/pages/ReviewPage.tsx`: for a generic (`csv`) file with `allIn`, `window.confirm("Every row in X is money in… Import anyway?")`; Cancel adds nothing and the notice says "X: not imported". ING files add "· read as an ING export" to the notice. The empty state says bunq and ING CSV exports work too.
- Check command: passed (typecheck, typecheck:functions, build).

**How it was tested** (scratch scripts in the session scratchpad, `reg/reg.ts` bundled with esbuild):
- Regression: bunq (with and without Interest Date, incl. two identical coffees), Revolut (pending, USD, exchange fee), generic mixed, generic all-in, generic two rows. Full `parseBankCsv` output **byte-identical to before** for all of them (same ids, amounts, payees, skips); only the new `allIn` field is added (true only for the 3-row all-positive generic file).
- ING comma (scratchpad `ing.csv`) and semicolon (with `Saldo na mutatie`, `Tag`) variants: bank `ing`; AH −23,45, rent −1.200, Ziggo −62,50, salary +3.500; payees are the real names.
- In the app (`npm run dev` from the proposals branch, Playwright 390x844): the all-positive generic CSV raised the confirm; dismissing it left 0 rows and "allin.csv: not imported". Then `ing.csv`: "ing.csv: 4 new · read as an ING export", header `4 · +€3.500 · −€1.286`. Shot: `shots/after-review-ing-import.jpg` (32 KB). Suggestions are empty in the shot only because the sample budget has no plan for November 2026 (the file's month), so `suggest` returns nothing; not a regression.

**Risks to state in the morning PR**
1. The ING header is the long-standing documented layout, written from knowledge, not checked against a real download. The branch only switches on when `Af Bij` exists; any other layout falls back to today's behaviour plus the new guard.
2. Duplicates on re-import: row ids hash `bank|account|date|signed amount|payee|description` (`bankParse.ts`, the `key` line). For ING, bank (`csv` → `ing`), sign and payee all change, so anyone who already imported ING files gets **new ids**: re-importing the same file adds every row again next to the old wrong ones, which stay until removed by hand. Not fixed (scope). Follow-up: compute the old id per ING row and replace unconfirmed old rows on import, or tell the user to clear old ING rows first. Ids for bunq, Revolut and generic CSVs are unchanged (verified).
3. Rabobank and ABN AMRO layouts are unchecked; the all-money-in guard covers them for now. The guard skips files under 3 rows and ING/bunq/Revolut files.
4. `Mutatiesoort` is not read as `kind` (left out to keep `bankMatch`'s Revolut-only `kind` check untouched).

## Dropped
- **B, weekend payday**: skipped, not attempted. Threading an `early` flag through `cycleRange` / `monthKeyForDate` / `cycleProgress` means ~20 call sites in 9 files plus a Settings switch; a missed call site would bucket rows into different months on different screens. It also needs an edge-case rule (payday 2 on a Sunday steps back into the previous month). Too much next to A for one coffee review; keep it as its own proposal on a later night, off by default.
- C, D: not in scope tonight (REM 2 ranks them later).

## Steps for non-code items
None: no approved journal items tonight.
