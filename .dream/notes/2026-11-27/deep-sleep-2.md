# Deep sleep 2026-11-27, round 2 (test the dreams)

Checked the 15 ideas in `rem-1.md` against the code (no code changed). App ran with `npm run dev` (local-only, sample budget from `seed.ts`, made-up spends and a made-up bunq CSV). Today is day 4/30 of the cycle (payday 24).

Answers to "Notes for pass 2":
- Nav strip overflows at 390px: **yes**. `.nav` is 197px wide with 389px of content; Review is cut to "Revi", Groceries and Settings are off-screen, and the Review badge ("4") is hidden.
- Quick add figure today: "Day-to-day left €660 · €24 / day for 27 days"; after three spends, "€564 · €20 / day". A per-day figure **already exists**.
- Manifest in the build: **none**. `build/` has only icons, index.html and assets; at runtime there's no `link[rel=manifest]` and no service worker is registered.

## Verdicts

### 1. Invite your partner: confirmed (big, and partly needs the owner)
- Real: one vault per user, `vaults.user_id` is the primary key (`migrations/0002_auth_and_vaults.sql:22-27`). The key comes straight from the passphrase (`src/lib/crypto.ts:46-56`), with no data key wrapped per member. `Txn` has no author field (`src/lib/types.ts:42-56`). The partner exists only as a name and an income source (`src/lib/store.tsx:240-261`).
- Change: envelope v2 (a random data key, wrapped once per member's passphrase), a membership/invite table, `functions/api/data.ts` reading by vault rather than `user_id`, and `Txn.by`.
- Breaks: `migrations/` is never-touch, so the schema is the owner's call. Change-passphrase and "locked on another device" (`App.tsx:44-48`) assume one key. Two writers mean more 409 conflicts on the single `version` (`data.ts:91-96`).

### 2. Who-owes-whom settle-up: partly true
- Already there: the partner's expected share and what's been received on `inc-partner` (plan, received, left in `calc.ts:137-142`, shown in the Income block).
- Real gap: the expected share is computed from **plan**, not actuals (`calc.ts:99`, `salaryPlan × (1 − split)`). Nothing turns it into one "owes you €X" figure on Budget, and there's no one-tap "Settled".
- Change: an `actualShare` alongside `partnerShare` in `computeMonth`, a card in `SidePanels`, and "Settled" dispatching an income txn on `inc-partner`.
- Breaks: the meaning of the partner source's plan (plan vs actual). Lines paid from savings must stay excluded, as `salaryPlan` already does.

### 3. Install like an app, open into Quick add: confirmed (small)
- Real: no manifest (`index.html:1-22`, `public/` icons only, none in `build/`).
- Note: phones already land on Quick add with no hash (`src/lib/router.ts:7-10`), so `start_url: "/"` gives the "open into Quick add" part for free. Shortcuts would be `/#/add` and `/#/review`.
- Change: `public/manifest.webmanifest` (name, `display: standalone`, `theme_color #050807`, a 192/512 icon, which needs adding since only a 180px apple-touch-icon exists), a `<link rel="manifest">`, and an optional iOS hint.
- Breaks: standalone has no browser back, and Quick add has no nav except "Full budget" (`App.tsx:19`). The sticky top bar ignores `env(safe-area-inset-top)`; only bottoms are handled (`styles.css:349,403`). Offline start needs a service worker, which is a separate step.

### 4. Share a bank export into Review: confirmed, Android only
- Real: import is only `<input type=file>` (`src/pages/ReviewPage.tsx:152`).
- Change: `share_target` in the manifest (needs 3), plus a service worker to receive the POST (a static Pages site can't read a multipart POST into the SPA without one). Then hand the file to `onFiles`.
- Breaks: no iOS support. It adds the first service worker (caching and update risk).

### 5. Live bank connection: confirmed problem; the owner decides
- Real: CSV only (`bankParse.ts`). GoCardless needs server-side secrets and a token flow, so the server would see transactions unless they're fetched and encrypted client-side. Breaks the "server can't read it" promise unless designed carefully, and needs new secrets and tables (`wrangler.toml` and `migrations/` are never-touch).

### 6. Year view: partly true
- Already there: a desktop-only "Periods" list grouped by year with per-month totals and bars (`src/components/SidebarBudget.tsx:44-80`; on phones `.sidebar-slot` is `display:none`, `styles.css:647`), and 6-period history per line (`src/lib/history.ts:15-27`, Quick add's peek).
- Real gap: no lines-by-months grid, no year totals or savings rate, and nothing on phones.
- Change: `#/year` route (`router.ts:3`), a page built from `computeMonth` per month key, and a nav entry (which makes idea 12 more pressing).
- Breaks: cycles are named by the month they end in (`types.ts:1`), so a "year" isn't Jan 1 to Dec 31. Lines are matched across months by id (`history.ts:13`), so renamed or recreated lines split.

### 7. Yearly bills set aside monthly: confirmed
- Real: `Line` has no frequency, due month or pot (`types.ts:10-21`). The only sign is the after-the-fact insight (`insights.ts:51-58`).
- Change: `Line.yearly?: { amount; dueMonth }`, plan = amount/12, and a "set aside so far" figure summed over months.
- Breaks: when the bill lands it's a big actual on one month. It must come out of the pot, not the month, which touches `computeMonth` totals, day-to-day and guidelines. The existing `fromSavings` flag (`types.ts:16-20`) is the closest model to reuse. `normalizeData`/`migrate.ts` must accept the new field, and older exports must still import.

### 8. Rollover: confirmed
- Real: "Copy to <next>" and "Start from" clone the plan only (`store.tsx:51-56,103-111`; `BudgetPage.tsx:100-106`). `left = plan − actual` with no carry-in (`calc.ts:114`).
- Change: `Line.rollover?: boolean`, plus carry-in computed from the previous month's `left` (derived, not stored, so edits to old months flow through).
- Breaks: chained carry across many months (one bad month drags every later one). The "salary not yet planned" and guideline maths should use plan, not plan+carry. The month list totals (`BudgetPage.tsx:61-75`).

### 9. Upcoming bills strip: confirmed
- Real: no recurring detection. Insights only regex-match plan fees (`insights.ts:107`) and count small repeats (`insights.ts:97-106`). Learned `bank.rules` (payee → line, `types.ts:84-85`) and row dates are the raw material.
- Change: a pure `recurring(data)` in `bankMatch.ts` (same `payeeKey`, ±10% amount, ~monthly over 2–3 cycles), a strip on Budget, and optionally subtracting from day-to-day.
- Breaks: it depends on people importing CSVs regularly. Fixed costs usually sit in non-day-to-day groups, so subtracting them from "day-to-day left" would double-count unless it's limited to day-to-day groups.

### 10. Safe to spend today: mostly wrong (already built)
- Already there: Quick add shows "€X / day for N days" (`QuickAddPage.tsx:153,194-202`), using `cycleProgress`, and it recalculates after each spend (€24 → €20 in the screenshots).
- Remaining sliver: no amber when today's spending passes the daily figure, and the per-day number is small and secondary to the cycle total. `Math.max(0, …)` hides how far over you are. Change: flip emphasis and colour by today's txns vs `perDay` at day start. Low risk.

### 11. Web push nudges: confirmed problem; heavy
- Real: no service worker, no push subscription storage, nothing scheduled server-side. It needs VAPID secrets, a subscriptions table (`migrations/`, never-touch) and a Cron trigger (`wrangler.toml`, never-touch). On iOS it only works once installed (needs 3). The owner decides.

### 12. Phone tab bar: confirmed (strongest small fix)
- Real: `.nav { flex-direction: row; overflow-x: auto }` (`styles.css:644`) inside a sticky top bar that also holds the privacy toggles (`Shell.tsx:86`). At 390px only Budget and Quick add are fully visible; the Review badge is off-screen (measured, see the shots). Quick add renders outside `Shell` with no nav at all (`App.tsx:19`).
- Change: phone-only bottom bar in `Shell` (Budget, Add, Review+badge, More), with Quick add wrapped or given the same bar, and `padding-bottom` with `env(safe-area-inset-bottom)`.
- Breaks: Quick add's keypad and save button already sit at the bottom (`styles.css:349`), so the bar must not cover them. Swipe-to-change-month on Budget (`motion.ts`) must not fight it. Privacy toggles need a new home.

### 13. Recovery kit: confirmed; split in two
- Real: a forgotten passphrase loses the vault (`crypto.ts:4-10`, README "Encryption"; `AccountSettings.tsx:93`).
- (a) A recovery key needs the same envelope v2 as idea 1 (a data key wrapped twice). It touches `crypto.ts`, `sync.ts`, change-passphrase and unlock, and is a security-sensitive review.
- (b) A "Backup due" reminder is small and client-only: store `lastExportAt` (per device, localStorage) when `downloadJSON` runs (`SettingsPage.tsx:127`), and show a quiet banner after 30 days. Risk: none to the data. The export is plaintext, so the copy should say so (it already does).

### 14. Year in Coster: partly true
- Real: no recap exists, and the data is there (`txns` with dates and `createdAt`).
- Wrong part: "you logged 412 spends **together**" has no basis, because `Txn` has no author (needs idea 1). It's seasonal and best built on idea 6's per-year aggregation. Timing: payday-24 cycles mean "December" ends on 23 Dec.

### 15. Split a receipt across lines: confirmed (Quick add part small, Review part not)
- Real: Quick add saves one txn on one line (`QuickAddPage.tsx:109-130`). Review accepts each row to one target (`bankMatch.ts:187-192`).
- Change (Quick add): after the total, add "Split" to pick a second line and amount, creating two txns.
- Breaks (Review): bank rows link 1:1 (`BankTxn.txnId`, `Txn.bankId`, `types.ts:54-55,75-76`). Undo and unlink assume one txn (`store.tsx:217-227,263-276`), and reconciliation matches by single amount (README). Splitting a bank row needs `txnIds[]` and is a real refactor.

## Summary
| # | Verdict | Size |
| --- | --- | --- |
| 1 | confirmed | large, owner (migrations, crypto) |
| 2 | partly true | small–medium |
| 3 | confirmed | small |
| 4 | confirmed (Android only) | medium (needs 3 + SW) |
| 5 | confirmed | large, owner |
| 6 | partly true | medium |
| 7 | confirmed | medium |
| 8 | confirmed | medium |
| 9 | confirmed | medium |
| 10 | mostly wrong (exists) | tiny remainder |
| 11 | confirmed | large, owner |
| 12 | confirmed | small–medium |
| 13 | confirmed | (a) large; (b) small |
| 14 | partly true | medium, after 6 |
| 15 | confirmed | Quick add small; Review large |

## Screenshots (`shots/`, 390x844, JPEG q70, all 24–35 KB)
- `before-quick-add-empty.jpg`: Quick add on first open (phone default route), showing "€660 day-to-day left, €24 / day for 27 days"; no nav except "Full budget".
- `before-quick-add-after-spends.jpg`: after three made-up spends, showing €564 and €20 / day; the per-day figure is already live (idea 10).
- `before-budget-top.jpg`: Budget on phone; the top nav strip cuts off at "Revi", and Groceries and Settings are off-screen (idea 12).
- `before-budget-scrolled.jpg`: the lower Budget: totals, "Where the salary goes", guidelines and insights; no year, upcoming-bills or settle-up card (ideas 2, 6, 9).
- `before-review-empty.jpg`: Review before import; the only entry point is "Import bank export…" (ideas 4, 5).
- `before-review-inbox.jpg`: Review with four made-up bunq rows, each mapped to one line (idea 15). The "4" nav badge is off-screen (idea 12).
- `before-settings.jpg`: the top of Settings: Account ("running without the cloud API"), Household (adults, partner share) and Groups with the day-to-day toggles (ideas 1, 2).
- `before-settings-backup.jpg`: Payday, Haptics and "Your data" (Export/Import JSON), the only backup path (idea 13).

No Groceries or Unlock shots: no idea touches Groceries, and Unlock doesn't appear in local-only mode.
