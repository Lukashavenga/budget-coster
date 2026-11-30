# REM 2026-11-27, pass 2 (reimagine)

Inputs: `rem-1.md` (15 ideas), `deep-sleep-2.md` (verdicts and measurements), `decisions.md` (no journal decisions, nothing dropped or "later"). No code and no memory changed in this pass. Concept mockups are in `mockups/` (HTML sources, `render.cjs` inlines `base.css.txt` and renders them) and the shots are in `shots/`.

Rendering note: Google Fonts can't be reached from the sandbox, so the renders use local OFL copies of Instrument Serif, Bricolage Grotesque and Geist Mono (the app's real faces). Instrument Sans stands in for Geist. Colours, radii, glass and button styles are copied from `src/styles.css` `:root` and component rules. All figures are example data.

## What deep sleep 2 changed

**Dropped**
- **10. Safe to spend today.** It's already built: Quick add shows "€24 / day for 27 days" and recalculates after each spend (`QuickAddPage.tsx:153,194-202`). The only thing left is an amber state when today's spending passes the daily figure. That's a one-line polish for a later night, not an idea worth a slot.
- **14. Year in Coster, "logged together".** `Txn` has no author, so the "together" figure has no basis. The recap waits until there's a year view (6) and a partner (1).

**Sharpened (kept in the pool, not picked tonight)**
- **2. Settle-up.** The real gap is narrower than pass 1 said. The partner's share is already worked out, but from **plan** (`calc.ts:99`). The idea becomes "an actuals-based `actualShare` plus one 'Settled' tap that logs income on `inc-partner`". Small to medium. It's the runner-up.
- **6. Year view.** A desktop-only "Periods" list already exists (`SidebarBudget.tsx:44-80`). The gap is on phones and in the grid. Cycles are named by the month they end in, so a "year" runs from 24 Dec to 23 Dec.
- **13. Recovery kit.** Split in two. (a) A recovery key needs envelope v2 (crypto), which is the owner's call. (b) The backup-due reminder is small and client-only, so it's picked below.
- **15. Split a receipt.** Only the Quick add half is small. Splitting a Review row needs `txnIds[]`.

**Owner's call (confirmed, but not dream-buildable):** 1 (invite partner: `migrations/` and crypto), 5 (bank connection), 11 (web push: VAPID, `wrangler.toml` cron, a migrations table). They stay on the list for the storyboard as "you" items.

## The four picked

| # | Idea | Why it's strong | Size | Touches never-touch? |
| --- | --- | --- | --- | --- |
| A | Backup-due reminder (13b) | It protects the one thing that can't be recovered. Client-only. | small | no |
| B | Phone tab bar (12) | A bug measured at 390px: Review is cut to "Revi", Groceries and Settings are off-screen and the badge is hidden | small–medium | no |
| C | Install as an app (3) | It turns the browser tab into a home-screen app, and phones already open on Quick add | small | no |
| D | Yearly bills set aside (7) | It's the spreadsheet habit the app lost, and today the app only notices a yearly bill after it lands (`insights.ts:51`) | medium | no (data model, `migrate.ts`) |

### Build tonight: A, the backup-due reminder

Why A and not B or C: it's the smallest change and it touches no layout. It can't make data worse, because it only reads and writes one localStorage key and calls the existing `downloadJSON`. Anyone can check it over coffee by setting a date in devtools. B changes the shell on every phone page and has to dodge the Quick add keypad. C on its own makes navigation worse in standalone mode (no browser back), so it should ship after or with B.

**Exact change (4 files, about 80 lines):**
1. `src/lib/backup.ts` (new). Two keys under `coster.backup`: `{ lastExportAt?: number; clockStart?: number; snoozeUntil?: number }`. Every read and write is wrapped in try/catch. If storage throws, `backupDue()` returns `false`, so it never nags in a private window. Exports:
   - `markExported(now = Date.now())`
   - `snooze(days = 7)`
   - `lastExport(): number | undefined`
   - `backupDue(data: AppData, now): { due: boolean; days?: number }`. It's due when the budget has something worth saving (at least one txn or a planned line) **and** the last export, or else `clockStart`, is 30 or more days old **and** it isn't snoozed. `clockStart` is set the first time it runs, so existing users get 30 days of grace, not a nag on first load.
2. `src/pages/SettingsPage.tsx`, "Your data" (around line 124-128):
   - The Export JSON `onClick` calls `downloadJSON(data); markExported();`.
   - Under the paragraph, add one mono line: "Last backup on this device: 21 Oct · 37 days ago", or "No backup from this device yet". The dot turns amber when it's due.
3. `src/components/Shell.tsx`: add a `<BackupNudge />` next to `<SyncNotice />` inside `<main>` (line 101). The copy is: "**Backup due.** Your last export from this phone was 37 days ago (21 Oct). If this browser's data is cleared, a backup is the only way back." Buttons are [Export JSON] (primary, calls `downloadJSON` then `markExported`) and "Remind me next week" (`snooze(7)`). In cloud mode the second sentence becomes "If the passphrase is ever lost, a backup is the only way back." That's true per `crypto.ts:4-10`. It isn't shown on Quick add, which renders outside `Shell` (`App.tsx:19`), so the fast path stays clean.
4. `src/styles.css`: a `.backup-nudge` rule next to `.sync-notice` (line 586) in the calm accent tint (`rgba(111,191,146,.07)` with a `.28` border), not amber. Amber in this app means "over plan" or "error".

Not touched: auth, crypto, `migrations/`, `wrangler.toml`, `.github/workflows/`, `.env*`, the export format. Check: `npm run typecheck && npm run typecheck:functions && npm run build`.

---

### A. Backup-due reminder

**Improved version, step by step**
1. A month after the last export (or a month after this ships, for people who never exported), the next time someone opens Budget, Review, Groceries or Settings, a calm green-tinted card sits at the top. It says how many days it's been and why it matters, in one sentence.
2. One tap on **Export JSON** downloads the same file as Settings does today. The card disappears and the clock resets.
3. **Remind me next week** hides it for 7 days. There's no dismiss-forever. The Settings toggle for that can come later if it annoys anyone.
4. Settings › Your data always shows "Last backup on this device: …", so it's visible without the nag. It also says plainly that the export isn't encrypted (that's already implied in today's copy, and now it's said outright).
5. It's tracked per device. If the partner's phone has never exported, it nudges there too. That's right, because each browser holds its own copy in local mode.

Borrowed from 1Password's Emergency Kit (rem-1, idea 13): make the safety net part of the normal flow and name the consequence plainly. Left out: printing and a recovery key (crypto, the owner's call).

```mermaid
flowchart TD
  O[Open a Shell page] --> S{localStorage readable?}
  S -- no --> N[No nudge]
  S -- yes --> D{Budget has txns or planned lines?}
  D -- no --> N
  D -- yes --> C{clockStart set?}
  C -- no --> C1[Set clockStart = now] --> N
  C -- yes --> A{Snoozed?}
  A -- yes --> N
  A -- no --> T{Days since lastExportAt or clockStart >= 30?}
  T -- no --> N
  T -- yes --> B[Show Backup due card]
  B -->|Export JSON| E[downloadJSON + markExported] --> N
  B -->|Remind me next week| Z[snoozeUntil = now + 7d] --> N
  SET[Settings › Export JSON] --> E
```

Before: `shots/before-settings-backup.jpg` (Export and Import only, no sign of when you last backed up).
Concept: `shots/concept-backup-due.jpg` (nudge card at the top of Settings, plus the "Last backup on this device" line in Your data; the top nav is deliberately left as it is today).

---

### B. Phone tab bar

**Sharpened from pass 1.** At 78px a column, all five routes fit in a bottom bar on a 390px screen, so there's no need for a "More" sheet. "Quick add" becomes **Add**, shown as the raised centre button. The privacy toggles keep their place in the top bar, which now has room for them because the nav has moved out. Quick add stays full-screen with **no** tab bar. It's a focused task like a camera screen, so its keypad and save button (`styles.css:349`) are never covered, and "Full budget" stays its way out.

**Improved version, step by step**
1. On a phone (≤760px), the top bar slims to the brand mark, "Coster *Budget*", and the In/Out privacy toggles.
2. A bottom tab bar sits above the home indicator (`padding-bottom: calc(10px + env(safe-area-inset-bottom))`). The tabs are Budget, Review (with the green badge, now always visible), **+ Add**, Groceries and Settings. The current tab gets the accent tick, the same 6px accent square the desktop nav uses, turned into a bar.
3. Tapping + opens Quick add full-screen. Saving a spend, or tapping "Full budget", goes back.
4. `.main` gets bottom padding equal to the bar's height, so the last card isn't hidden. Swipe-to-change-month on Budget is horizontal and doesn't fight with taps on the bar.

**Files (later night):** `src/components/Shell.tsx` (render the `NAV` list a second time as `<nav class="tabbar">`, phone-only, with icons) and `src/styles.css` (phone media query: hide `.nav` in the top bar, add `.tabbar`, safe-area padding, plus `env(safe-area-inset-top)` on the sticky top bar for C).

Borrowed from the Apple HIG tab bars guidance (five or fewer items, badges for new content) and MacStories (thumb reach). Left out: a "More" overflow (not needed) and hide-on-scroll (adds motion for little gain).

```mermaid
flowchart LR
  P{Viewport <= 760px?} -- no --> SB[Desktop sidebar, unchanged]
  P -- yes --> R{Route}
  R -- add --> Q[Quick add full-screen, no tab bar]
  Q -->|Save / Full budget| BU
  R -- budget/review/groceries/settings --> T[Slim top bar: brand + In/Out]
  T --> BAR[Bottom tab bar: Budget · Review 4 · + · Groceries · Settings]
  BAR -->|+| Q
  BAR -->|Review| RV[Review, badge visible]
  BAR -->|Budget| BU[Budget]
```

Before: `shots/before-budget-top.jpg` (nav strip cut at "Revi", badge and two routes off-screen).
Concept: `shots/concept-tab-bar.jpg`.

---

### C. Install as an app (manifest, shortcuts, iOS hint)

**Sharpened from pass 1.**
- "Open straight into Quick add" comes free with `start_url: "/"`, because phones without a hash already route to `add` (`router.ts:7-10`).
- Manifest `shortcuts` work on Android/Chrome only. iOS ignores them. So the iOS **Add to Home Screen** hint is the part that reaches every phone, and shortcuts are a bonus.
- Standalone mode has no browser back button. So C should ship with or after B, and the sticky top bar needs `env(safe-area-inset-top)` so it doesn't sit under the notch.
- There's no offline start without a service worker. That's a separate step (it's needed for idea 4 anyway).

**Improved version, step by step**
1. `public/manifest.webmanifest` sets:
   - `name` "Coster Budget", `short_name` "Coster"
   - `start_url` "/", `display` "standalone"
   - `background_color` and `theme_color` `#050807`
   - icons 192 and 512 (new PNGs drawn from `favicon.svg`; today only a 180px apple-touch-icon exists)
   - `shortcuts`: "Add spend" → `/#/add`, "Review bank rows" → `/#/review`
2. `index.html` gets `<link rel="manifest">` and `apple-mobile-web-app-capable`, with `-status-bar-style` set to `black-translucent`.
3. The first time someone uses Quick add in iOS Safari (not standalone, detected with `navigator.standalone === false`), and only after they've saved a spend, a glass sheet appears. The heading is "Keep it one tap away", with two steps (Share, then Add to Home Screen) and the buttons "Not now" and "Got it". It's shown once and remembered per device.
4. From then on: tap the € icon and Quick add opens full-screen. On Android, long-press it for Add spend or Review.

Borrowed from MDN and web.dev (manifest and shortcuts), and the "Quick actions" people know from banking apps. Left out for now: service worker and offline start, and a share target (Android-only, needs a service worker).

```mermaid
flowchart TD
  M[Add manifest + icons + link tag] --> I{Platform}
  I -- Android Chrome --> AI[Install prompt / menu → icon on home screen]
  AI --> LP[Long-press: Add spend · Review bank rows]
  I -- iOS Safari --> FS[First saved spend in Quick add]
  FS --> H{Standalone? or hint seen?}
  H -- yes --> X[Nothing shown]
  H -- no --> HS[Sheet: Share → Add to Home Screen]
  HS --> HI[Icon on home screen]
  AI --> L[Launch → start_url / → phone routes to Quick add]
  HI --> L
  LP --> L2[/#/add or /#/review/]
```

Before: `shots/before-quick-add-empty.jpg` (a browser tab; Quick add's only way out is "Full budget").
Concept: `shots/concept-install.jpg` (standalone Quick add with status-bar padding and the one-time install sheet, including the Android shortcut menu).

---

### D. Yearly bills set aside monthly

**Sharpened from pass 1.** Reuse the `fromSavings` pattern (`types.ts:16-20`): a flag on a line that changes which totals it counts in. Nothing new is stored except the yearly fields. "Set aside so far" is derived from past months, like rollover would be, so edits to old months flow through.

**Improved version, step by step**
1. In a line's menu, under "How often?", choose **Once a year**, enter **€384** and **due in April**. The line's plan becomes €32/month (amount ÷ 12, rounded to cents, with the last month taking the remainder).
2. In the table, the line shows a small **YEARLY** tag, "€384 due in April · €256 set aside", and a thin progress track.
3. A **Set aside for yearly bills** panel in `SidePanels` lists each pot, soonest due first, with "due Feb · 2 months to go", and a footer with "Planned this month €50 · Held so far €436".
4. When the bill lands in its due cycle, that line's actual is checked against the pot (set aside + this month's plan), not against the single month. The month's "Spent so far", day-to-day and guideline maths count only the monthly plan for yearly lines, the same way they already exclude `fromSavings`. A note under the line says "€384 paid from the yearly pot".
5. After the due month, the pot resets to zero and starts filling again.
6. The existing insight "One-off €X … looks like a yearly bill" (`insights.ts:51-58`) gets a **Make it yearly** action that fills the form in step 1.

**Files (later night):**
- `src/lib/types.ts`: `Line.yearly?: { amount: number; dueMonth: number }`
- `src/lib/calc.ts`: pot and exclusion maths
- `src/lib/migrate.ts` and `normalizeData`: accept the new field; older exports still import
- `src/components/BudgetTable.tsx` and `SidePanels.tsx`: tag, track and panel
- `src/lib/insights.ts`: the action

No `migrations/` change is needed, because the data is an encrypted JSON blob.

Borrowed from YNAB Targets and "true expenses" (a target by date, with the monthly amount worked out) and Revolut Vaults (a visibly separate pot). Left out: real money movement (the app tracks money; it doesn't move it).

```mermaid
flowchart TD
  L[Line menu: How often? → Once a year, €384, due April] --> P[plan = 384/12 = €32 each month]
  P --> MO[Each cycle: plan counts in Planned; pot += €32]
  MO --> DUE{Cycle = due month?}
  DUE -- no --> MO
  DUE -- yes --> BILL[Bill €384 logged on the line]
  BILL --> CMP[Compare actual with pot + plan, not with month]
  CMP --> EX[Excluded from Spent / day-to-day / guidelines beyond the €32]
  EX --> RST[Pot resets after due month]
  RST --> MO
  INS[Insight: One-off looks like a yearly bill] -->|Make it yearly| L
```

Before: `shots/before-budget-scrolled.jpg` (salary split, guidelines and insights; no sign of upcoming yearly bills).
Concept: `shots/concept-yearly-bills.jpg` (Housing expanded with two YEARLY lines, the pots panel, and the "How often?" editor).

## Runner-up and order
- Runner-up: **2. Settle-up on actuals** (a small `computeMonth` addition plus a card). It gets picked if the household actually splits groups (the `split` field is set in their data, which only they can confirm).
- Suggested order: A tonight → B → C (ship together or B first) → D. 1, 5, 11 and 13a go to the storyboard as "you" items.

## Files written this pass
- `rem-2.md`
- `mockups/base.css.txt`, `mockups/render.cjs`, `mockups/concept-backup-due.html`, `mockups/concept-tab-bar.html`, `mockups/concept-install.html`, `mockups/concept-yearly-bills.html`
- `shots/concept-backup-due.jpg` (35.7 KB), `shots/concept-tab-bar.jpg` (28.1 KB), `shots/concept-install.jpg` (24.6 KB), `shots/concept-yearly-bills.jpg` (33.6 KB). All 390x844, JPEG q70, under 150 KB (checked with `ls -l` and `file`).
