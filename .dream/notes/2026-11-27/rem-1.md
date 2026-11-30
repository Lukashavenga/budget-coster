# REM 2026-11-27, pass 1 (wander)

Lens: two people running one household budget, mostly on phones, who used to keep it in a yearly spreadsheet. Tonight's code changes were docs-only (`0a9d21b`, `7cebf35`), so this pass looks at the product as a whole. Last night's items (Access on previews, legacy `budgets` purge, CLAUDE.md index) are not repeated. No decisions on file, so nothing is off-limits.

## What I saw from the user's side
- One account, one passphrase. The partner exists only as a name and a split (`Settings.household.partner`, `Group.split`, auto income source `inc-partner` in `src/lib/store.tsx:240-260`). The partner can't sign in and log their own coffee unless they share the owner's email login and passphrase.
- No web app manifest and no service worker (`public/` has only icons; `index.html` has only `theme-color`). On a phone it's a browser tab, not an app: no home-screen launch into Quick add, no offline start, no push.
- Phone nav is the desktop sidebar squeezed into a horizontal scroll strip at the top (`styles.css:644`), five items, with Review's badge possibly off-screen.
- The budget is month-by-month. The spreadsheet it replaces was yearly, but there's no year view, and yearly bills only show up after the fact as an insight ("One-off €X ... looks like a yearly bill", `src/lib/insights.ts:51-58`).
- Bank data arrives by exporting CSVs from bunq/Revolut and uploading them (`src/pages/ReviewPage.tsx`, `src/lib/bankParse.ts`). On a phone that's several steps in the bank app, then the Files picker.
- A forgotten passphrase loses everything; the JSON export is the only backup (README, Encryption).
- Money left over at the end of a cycle simply ends; "Copy to <next month>" copies the plan, not what was left.
- Insights exist (`spendingInsights`) but they're a list on a page; nothing reaches you at the moment it matters (payday, near over-plan, end of cycle).

## Ideas

### 1. Invite your partner (bold)
**Problem.** Half the household can't log spends, so the owner relays receipts or the budget drifts. The `split` model already assumes two people.
**Idea.** A second member on the same encrypted vault: the owner sends an invite link, the partner signs in with their own email, and the vault key is shared to them (wrapped per member) so the server still can't read it. Each spend shows who logged it.
- [YNAB Together](https://www.ynab.com/ynab-together): up to 6 people share one subscription, and each person chooses which budgets to share, so joint and private money live side by side.
- [Monarch for Couples](https://help.monarch.com/hc/en-us/articles/20926382202004-Monarch-for-Couples): invite a partner as a household member with their own login, both see the same accounts and budget at no extra cost.
- [Monzo joint accounts](https://monzo.com/features/joint-accounts): both partners get their own card and app view of one shared balance, with instant notifications when either one spends.

### 2. "Who owes whom" settle-up card
**Problem.** Groups have a split (`Group.split`), and the partner's share becomes an expected income source, but there's no single answer to "how much do you owe me this month?".
**Idea.** A card on Budget: "Sam owes you €312 for November", from shared groups' actuals × split minus what's been received on `inc-partner`. One tap on "Settled" logs the transfer as income on that source.
- [Splitwise](https://splitwise.uservoice.com/knowledgebase/articles/1088920-how-do-i-use-splitwise): keeps a running balance between people and gives one "settle up" amount instead of a list of debts.
- [YNAB + Splitwise guide](https://support.ynab.com/en_us/splitwise-and-ynab-a-guide-H1GwOyuCq.md): YNAB's own guide shows couples tracking the "owed" side as a category, which is exactly the gap here.

### 3. Install it like an app, open straight into Quick add
**Problem.** The fastest flow (Quick add, default on phones) still starts with opening a browser and loading a tab.
**Idea.** Add a web app manifest with `display: standalone`, the dark theme colour, and shortcuts ("Add spend", "Review"), plus a gentle "Add to Home Screen" hint on iOS. Long-press the icon, tap "Add spend", type the amount.
- [MDN: expose common actions as shortcuts](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Expose_common_actions_as_shortcuts): manifest `shortcuts` give the installed icon a long-press menu that deep-links into a task.
- [web.dev: add a web app manifest](https://web.dev/add-manifest): name, icons, `display` and `start_url` are what turn a site into an installable app with its own window.
- [web.dev: create app shortcuts](https://web.dev/patterns/web-apps/shortcuts): a worked pattern for shortcut entries with icons and URLs, the web version of the native "Quick actions" people know from banking apps.

### 4. Share a bank export straight into Review
**Problem.** Importing bunq/Revolut CSVs on a phone means export, save to Files, open the app, pick files.
**Idea.** Register the installed app as a share target for `.csv`: in the bank app, Share the export, pick "Coster Budget", land on Review with the rows parsed.
- [web.dev: receive shared files](https://web.dev/articles/files/receive-shared-files): `share_target` in the manifest puts the web app in the OS share sheet and posts the file to a route.
- [Chrome: Web Share Target API](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target): supported for installed web apps on Android; iOS doesn't support it, so keep the file picker as the fallback.

### 5. Live bank connection instead of CSVs (bold)
**Problem.** Review only knows what you remembered to export. Reconciliation is the best part of the app and the most manual.
**Idea.** Optional open-banking link (PSD2, EU) for bunq and Revolut: transactions land in the Review inbox every day. Must keep the "server can't read your budget" promise, so it needs real thought (fetch in the browser, or encrypt on arrival). A call for the owner.
- [GoCardless Bank Account Data](https://developer.gocardless.com/bank-account-data/overview): one API for read-only transactions from thousands of EU banks (formerly Nordigen), used by many indie budget apps.
- [Open Banking Tracker: GoCardless and bunq](https://openbankingtracker.com/gocardless/bunq): lists bunq as covered through GoCardless.
- [Actual Budget sync](https://actualbudget.org/docs/getting-started/sync/): a privacy-first, end-to-end-encrypted budget app that still offers bank sync via GoCardless, so the two can coexist.

### 6. Year view: the spreadsheet, but alive
**Problem.** The thing being replaced was a yearly sheet. People still think "how did we do this year?" and "what's coming in March?", and the app answers only one month at a time.
**Idea.** A `#/year` page: lines down, months across (plan, actual, heat-shaded over/under), a totals column, and the year's savings rate. On phones, a vertical list of months with a sparkline per group.
- [Copilot Money: editing budgets by month](https://help.copilot.money/en/articles/6206293-editing-budgets-by-month): shows and edits a category's budget across months in one place.
- [Monzo Trends](https://monzo.com/help/budgeting-overdrafts-savings/what-trends-tab-web): spending by category over months in one scrollable chart, so patterns show up without opening each month.

### 7. Yearly bills set aside monthly (sinking funds)
**Problem.** Water board tax, insurance and similar bills blow up one month; the app only notices afterwards (`insights.ts:51`).
**Idea.** Mark a line "yearly, due in March, €480": it plans €40 a month, shows "€320 of €480 set aside", and when the bill hits, it comes out of the pot instead of the month.
- [YNAB Targets](https://support.ynab.com/en_us/getting-started-with-targets-ryAEP08xC): set a target amount by a date and YNAB works out the monthly amount to set aside.
- [YNAB: non-monthly expenses](https://www.ynab.com/non-monthly-expenses-for-your-budget): the "true expenses" idea, turning big rare bills into small monthly ones.
- [Revolut Vaults](https://www.fintechfutures.com/digital-banking/revolut-unveils-new-savings-solution-vaults): separate pots for a goal, filled automatically, so money for a purpose is visibly set apart.

### 8. Rollover: what's left carries on
**Problem.** If groceries finish €40 under, that money just vanishes from view. The next plan starts as a copy, not from reality.
**Idea.** Per line or group, opt in to rollover: next month's "left" starts with last month's surplus (or deficit). "Copy to December" offers "carry €40 left on Groceries".
- [Copilot Money: budget rollovers](https://help.copilot.money/en/articles/3790828-budget-rollovers): leftover or overspent amounts roll into next month per category.
- [Monarch: rollover budgets](https://help.monarch.com/hc/en-us/articles/4411119762196-Rollover-Budgets): rollover on a category with a starting balance, good for irregular spending.

### 9. Upcoming bills strip
**Problem.** Fixed costs (rent, insurance, subscriptions) are just plan amounts; you can't see what's still going to leave the account before payday.
**Idea.** Recurring payees learned from Review (same payee, similar amount, monthly) become "expected": a strip on Budget shows "Still to come before 24 Dec: rent €1.250, Ziggo €55", and "day-to-day left" accounts for them.
- [Copilot Money: create recurrings](https://help.copilot.money/en/articles/3760068-create-recurrings): detects recurring charges and shows upcoming ones with due dates on the dashboard.
- [Copilot: optimize recurrings](https://help.copilot.money/en/articles/3783499-optimize-recurrings): lets you tune amount ranges and frequency so the prediction stays right.

### 10. "Safe to spend today"
**Problem.** Quick add shows day-to-day left for the cycle; on day 6 of 31 a big number feels like permission.
**Idea.** One big figure on Quick add: "€23 a day for the next 25 days", recalculated after each spend, turning amber when today's spend passes it. Uses `cycleProgress` already in `src/lib/cycle.ts`.
- [Monzo: left to spend](https://monzo.com/help/budgeting-overdrafts-savings/what-is-left-to-spend/): shows what's left after bills until payday, the number people check before buying.
- [Monzo community: daily left to spend](https://community.monzo.com/t/daily-left-to-spend/171076): a long-running request from users for exactly the per-day version, which shows the demand.

### 11. Nudges at the right moment (web push)
**Problem.** Insights and the Review badge only work if you open the app.
**Idea.** Opt-in push for an installed app: "Payday: start December's plan?", "Eating out is at 90% with 9 days to go", "12 bank rows to review". Few, specific, off by default. Server only sends a generic ping; the phone works out the text locally from the decrypted budget, so nothing leaks.
- [WebKit: Web Push for web apps on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/): since iOS 16.4 home-screen web apps can receive push, so this works on iPhones too.
- [Monzo joint accounts](https://monzo.com/blog/monzo-us-blog/joint-accounts-get-started): instant spend notifications are a core part of how couples stay in sync.

### 12. Phone tab bar instead of a scrolling strip
**Problem.** Five routes in a horizontal scroll at the top; on a narrow phone, some are off-screen and far from the thumb.
**Idea.** A bottom tab bar on phones: Budget, Add (big centre button), Review (with badge), More (Groceries, Settings).
- [Apple HIG: tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md): use a tab bar for top-level navigation, keep it to about five items, show badges for new content.
- [MacStories: iPhone tab bar lessons](https://www.macstories.net/links/iphone-tab-bar-lessons/): why bottom tabs beat hidden or top navigation for one-handed phone use.

### 13. Recovery kit for the passphrase
**Problem.** "A forgotten passphrase can't be recovered." One bad day and a year of budget is gone, unless someone remembered to export JSON.
**Idea.** At passphrase setup, offer a printable/saveable "Recovery kit" with a random recovery key that also unlocks the vault (a second wrapped copy of the key). Plus a quiet monthly "Backup due" reminder that downloads the JSON in one tap.
- [1Password Emergency Kit](https://support.1password.com/emergency-kit/): a one-page PDF with your account details and Secret Key, made at sign-up, to print or store safely.
- [1Password recovery codes](https://support.1password.com/recovery-codes/): a single-use code that restores access if you forget your password, without the company being able to read your data.

### 14. Year in Coster (bold, seasonal)
**Problem.** Tonight is late November. The yearly spreadsheet used to have a "how did we do" moment; the app has none.
**Idea.** In late December, a swipeable story: total saved, savings rate vs guideline, the line you beat most, the month that ran hottest, eating-out count, "you logged 412 spends together". Built locally from the decrypted data, never sent anywhere.
- [Year in Monzo](https://monzo.com/blog/how-we-wrote-5-million-years-in-monzo): a personalised yearly recap that users share; Monzo wrote about generating millions of them.
- [Year in Monzo 2024 community thread](https://community.monzo.com/t/year-in-monzo-2024-is-here/172368): the "nice or savage" tone choice shows how playful framing makes money facts fun to read.

### 15. Split a receipt across lines
**Problem.** One supermarket trip is groceries plus household plus a gift; Quick add takes one amount for one line.
**Idea.** On Quick add, "Split" after typing the total: drag portions onto two or three lines, the rest stays on the first. Same for a bank row in Review.
- [Splitwise itemize](https://thepaypers.com/payments/news/splitwise-launches-itemize-receipt-splitting-feature-in-the-us-and-uk): scan a receipt and assign items to people; the same idea works for assigning to budget lines.
- [Copilot: spread a transaction](https://copilot.canny.io/feature-requests/p/spread-a-transaction-over-a-period-of-time): a requested feature to spread one charge over months, the time-axis version of splitting.

## Notes for pass 2
- Strongest on user value vs fit: 1 (partner), 3 (install + shortcut), 7 (yearly bills), 10 (safe to spend today), 12 (tab bar), 13 (recovery kit). 6 (year view) is the one most tied to "replaces a yearly spreadsheet".
- 1, 5, 11 and 13 touch the encryption model; each needs a "server still can't read it" story and is partly a "you" call.
- 4 is Android-only (no Web Share Target on iOS); check which phones the household uses before pushing it.
- Deep sleep 2 should check: whether phones really see the nav strip overflow at 390px, the exact Quick add figure today, and whether any manifest exists in the build output.
