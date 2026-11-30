# REM 2026-11-29, pass 1 (wander)

Lens: two adults in the Netherlands running one household budget, mostly on phones, replacing a yearly spreadsheet (`.dream/config.md`). Tonight's window has no code change (`deep-sleep-1.md`: only `78ed546`, notes), so this pass ignores what changed and walks the parts of the product earlier nights skipped: bank import, payday and the cycle, editing the plan across months, paid from savings, privacy blur, first run (sign-up, passphrase, sample budget), Groceries, and the Dutch context.

What I read: tonight's `deep-sleep-1.md` and `decisions.md`; `rem-1/2/3.md` from 2026-11-27 and 2026-11-28; the journal `nights` for 2026-11-26, 27 and 28 (read as data). `decisions` is empty, so nothing is dropped or on hold. `CLAUDE.md` is the Project Board section only, and `.agent/` doesn't exist. Source: `src/lib/{types,cycle,format,calc,insights,guidelines,seed,bankParse,bankMatch,privacy}.ts*`, `src/pages/{Budget,Groceries,Review,Settings,SignIn,Unlock,QuickAdd}Page.tsx`, `src/components/{Shell,BudgetTable,GroupsSettings,SidePanels}.tsx`.

Not repeated: backup reminder (#15), phone tab bar, partner logins, Quick add notices (#17), three-way sync merge, locked backup to iCloud/Drive, review cards, or any of the 11-27 and 11-28 lists (year view, sinking funds, rollover, upcoming bills, safe-to-spend, savings goals with a face, Ziggo price rise, Face ID, recovery kit, receipts, and the rest). Where an idea below touches one of them, it says so.

Web search was available. Every link below came up in tonight's searches, except the two marked "(known)", which are well-known reference pages I'm confident of.

## What I saw from the user's side
- **An ING export would come in wrong.** The CSV reader finds columns by exact header name (`bankParse.ts:77-84`). An ING export puts the sign in a separate "Af Bij" column with unsigned amounts, and calls the name column "Naam / Omschrijving". Neither is handled (`bankParse.ts:94-107`, and there's no "Af Bij" anywhere in `src/`). So every ING row would arrive as money in, under the wrong payee. The app only knows bunq and Revolut by name, and the error message says so (`:97`).
- **The cycle doesn't know about weekends.** The cycle starts on the payday number, clamped to the length of the month (`cycle.ts:33-35, 57-61`). When the 25th is a Sunday, Dutch employers pay on Friday the 23rd. That salary row, plus Friday's and Saturday's shopping, then lands in the old month (`bankMatch.ts:127` and `:188` use the same `monthKeyForDate`).
- **Plan edits only change one month.** `updateLine` edits the month on screen. The savings toggle says so in a comment: "This month only" (`BudgetTable.tsx:285`). "Use as plan" in Groceries does the same (`GroceriesPage.tsx:142-147`). With next month already started, or the year planned ahead as in the old spreadsheet, every change has to be repeated month by month.
- **The year has known bumps the plan can't hold.** Rent goes up on 1 July. Health premiums change on 1 January. Holiday pay arrives in May and some people get a year-end bonus in December. A month plan is copied forward unchanged (`createMonth`/`copyMonth`), so these changes have to be remembered and typed in on the day.
- **"Paid from savings" draws on a pot nobody can see.** Lines can be marked as paid from savings (`types.ts:16-20`), and their totals are tracked separately (`calc.ts:117-123`). The money going in, the seed's "Savings / investing" line, is a separate thing. Nothing answers "how much is in savings now, after the notary?"
- **Hide figures is a sidebar switch, and only that.** `privacy.tsx` blurs figures through attributes on `<html>` and remembers the setting. It doesn't react to the app being backgrounded, so the phone's app switcher shows the last screen with every figure on it.
- **First run starts from a made-up budget.** Create offers "Start with the sample budget" or blank (`UnlockPage.tsx:44-47`), even though the app can already read months of bank history and suggest lines for it (`bankMatch.ts`).
- **Choosing the passphrase is the scariest moment, and it's a bare field.** There's a minimum length and the hint "A few unrelated words work well" (`UnlockPage.tsx:151`). Nothing helps you pick one, and nothing helps you keep it.
- **Review confirms rows, but never says "this month is accounted for".** Quick adds that never matched a bank row stay as they are. They could be cash, or a duplicate of a row filed under a different line.
- **The grocery paste needs spreadsheet syntax** (`name; qty; unit price; times per week`, `GroceriesPage.tsx:16-45`). A real list, copied from Notes or the AH app, is mostly skipped.
- **The household is Dutch, but the app is English.** Numbers use `nl-NL` (`format.ts:1-2`). Month names, dates (`cycle.ts:3-5`) and every label are English, and `index.html` has `lang="en"`. Bank text, payees and Nibud guideline notes are Dutch.

## Ideas

### 1. Read ING (and Rabo, ABN AMRO) exports correctly (safe)
**Problem.** Anyone with an ING account gets a file that "imports" with every spend shown as income and the payee taken from the description. That's worse than an error, because it looks like it worked.
**Where.** `src/lib/bankParse.ts:77-107` (exact header match, no "Af Bij"), the error copy at `:97`, and the file picker copy in `ReviewPage.tsx`.
**Idea.** Recognise ING's header: apply the sign from "Af Bij" (Af = out), and read the name from "Naam / Omschrijving", counterparty from "Tegenrekening" and the note from "Mededelingen". Check the Rabobank and ABN AMRO CSV layouts the same way. As a guard for any bank: if an import has no negative amounts at all, stop and ask instead of filing everything as money in. Deep sleep 2 should confirm the ING layout against a public sample before anyone builds this.
**Research.**
- [Yuki: ING bank export files](https://support.yuki.nl/en/support/solutions/articles/80000787467-ing-bank-export-files): an accounting app's guide to which ING export to pick. Dutch bookkeeping tools treat ING's CSV as its own format, not a generic one.
- [Odoo Community: ING (NL) bank statements import](https://odoo-community.org/shop/ing-nl-bank-statements-import-105): a dedicated ING parser module, more evidence that the generic path isn't enough.
- [YNAB: File-based import](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo.md): a column-mapping preview before rows commit, so a wrong sign shows up before it's saved.

### 2. A payday that knows about weekends (safe; bold variant)
**Problem.** "Salary on the 25th" really means "the last working day on or before the 25th". On weekend months, the cycle starts two days late and the first spends of the new month land in the old one.
**Where.** `src/lib/cycle.ts:33-61` (`paydayIn`, `cycleRange`, `monthKeyForDate`); the Payday setting in `SettingsPage.tsx`.
**Idea.** Safe: one setting, "If payday falls on a weekend, salary comes the Friday before" (Dutch public holidays could follow later). Bold: let the salary itself start the cycle. When Review confirms a salary row (`why: 'salary'`, `bankMatch.ts:142-144`), that date becomes the month's start, so the budget follows the money and not the calendar.
**Research.**
- [Radboud University: payment dates for salary, holiday pay and year-end bonus](https://www.ru.nl/medewerkers/services/personele-zaken/salaris-en-keuzemodel/salaris/betaaldata-salaris-vakantiegeld-en-eindejaarsuitkering): a Dutch employer publishing exact pay dates that move with weekends.
- [Leiden University: payment date 21 February](https://www.staff.universiteitleiden.nl/announcements/2025/02/payment-date-21-february?cf=gast): a real example of salary paid early because of the weekend.
- [YNAB: How to adjust your plan on any pay cycle](https://support.ynab.com/en_us/how-to-adjust-your-plan-on-any-pay-cycle-HkpGZdW1o.md): YNAB plans around when money actually arrives, not a fixed day.

### 3. "Change this month and the ones after" (safe)
**Problem.** You raise Rent in December, and January, already started, still has the old figure. In the spreadsheet you'd drag the cell to the right. Here you open each month.
**Where.** The `updateLine`/`updateIncomeSource` actions in `src/lib/store.tsx` (the `...From` variants exist for add, move and delete, but not for amounts); `InlineEdit.tsx`; `BudgetTable.tsx:285`; `GroceriesPage.tsx:142` (Use as plan).
**Idea.** After any amount edit, when later months already have a plan, a small inline choice appears: "Only December · December and later (3 months)". Default to "only this month" so nothing changes by surprise. The same choice goes on "Use as plan" and the savings toggle.
**Research.**
- [Google Calendar: changes to "all following" behaviour](https://developers.googleblog.com/changes-to-all-following-behavior-in-google-calendar/): "this event / this and following / all" is the pattern people already know for editing a repeating thing.
- [YNAB: Creating a plan template](https://support.ynab.com/en_us/creating-a-plan-template-ByZJZx_R9.md): a reusable plan you apply to future months instead of re-typing.

### 4. The Dutch money calendar: plan the known changes once (bold)
**Problem.** The year's bumps are predictable, and the old yearly spreadsheet held them in its columns: rent up on 1 July, new health premium in January, holiday pay in May, year-end bonus in December, municipal tax in instalments. The app copies one month forward, so each bump arrives as a surprise.
**Where.** `types.ts` (`Line` has only `plan`); `createMonth`/`copyMonth` in `store.tsx`; the Budget empty state (`BudgetPage.tsx:133-152`); income sources.
**Idea.** Give a line an optional "from <month>: €X" step ("Rent €1.200 → €1.253 from July"). Copying forward picks up the right figure, and the Budget page shows a quiet "changes in July" chip. One-off income events work the same way ("Holiday pay, May, €2.640"), and `insights.ts` could suggest what to do with it. This is different from 11-27's sinking funds and year view. It doesn't set money aside or show twelve columns. It just makes each new month start right. It pairs well with idea 3.
**Research.**
- [Rijksoverheid: maximum rent increase 2026](https://www.rijksoverheid.nl/actueel/nieuws/2025/12/15/maximale-huurverhoging-2026-in-sociale-sector-41-middenhuur-61-en-vrije-sector-44): social 4,1%, mid-rent 6,1% and private 4,4%, from 1 July. A known date and a known cap, so the app could even suggest the step.
- [Rabobank: holiday pay](https://www.rabobank.nl/particulieren/financieel-gezond/inkomsten-en-uitgaven/besteding-vakantiegeld): a Dutch bank coaching people to plan holiday pay before it lands.
- [YNAB: Scheduled transactions](https://support.ynab.com/en_us/scheduled-transactions-a-guide-BygrAIFA9.md): future money events entered once and shown ahead of time.

### 5. A savings pot with a balance (bold)
**Problem.** "Paid from savings" is honest bookkeeping, but the person can't see the pot it comes from. Before booking notary fees, they want to know what will be left.
**Where.** `types.ts:16-20` (`fromSavings`), `calc.ts:117-123` (`savingsPlan/Actual`), `BudgetTable.tsx:110-115` (the "Paid from savings" total row), the seed's `savings` line (`seed.ts`).
**Idea.** One "Savings pot" with a starting balance you type once. It goes up with what's confirmed on Savings lines and down with paid-from-savings actuals, month by month. It shows as one line under the savings total: "Pot €8.420 → €6.900 after this month". This is the ledger under 11-28's "savings goals with a face", not the goals themselves, and it could later carry them.
**Research.**
- [Monzo: Pots goals](https://monzo.com/blog/2018/08/02/pots-goals): a named pot with a balance and a target, always visible next to spending.
- [Monzo: Budget like a pro with Pots](https://monzo.com/features/pots): money set aside has its own place, so "spendable" and "saved" never blur.
- [YNAB: Getting started with targets](https://support.ynab.com/en_us/getting-started-with-targets-ryAEP08xC.md): the balance and the target live on the same row.

### 6. Health deductible (eigen risico) meter (safe, small)
**Problem.** Every adult has a €385 yearly health deductible. Couples lose track of how much has been used, which matters in November and December, when it's worth booking care before the counter resets on 1 January.
**Where.** A health line (the seed has none; `seed.ts` has only Insurance under Housing); `guidelines.ts` (there's already a pattern for sourced Dutch reference figures); `insights.ts` (a seasonal insight).
**Idea.** Mark a line as "health costs (eigen risico)". The line then shows "€210 of €385 used this year" per adult, plus a December insight. The figure comes from a dated government source, just as Nibud figures do in `guidelines.ts`.
**Research.**
- [Rijksoverheid: eigen risico zorgverzekering](https://www.rijksoverheid.nl/vraag-en-antwoord/zorgverzekering/eigen-risico-zorgverzekering): the official amount and what counts toward it.
- [Consumentenbond: eigen risico](https://www.consumentenbond.nl/zorgverzekering/eigen-risico): consumer advice on paying it off and timing care. The Dutch audience trusts this source.

### 7. Hide figures that also covers the app switcher (safe)
**Problem.** The blur protects the screen while someone is looking at it. The iOS app switcher (and a screenshot of it) still shows the last screen with every figure, and the blur is all-or-nothing per side.
**Where.** `src/lib/privacy.tsx` (no `visibilitychange`/`pagehide`); `PrivacyToggles` in `Shell.tsx`.
**Idea.** Add an option, "Blur when I leave the app": on `visibilitychange` to hidden, set both blur attributes, and clear them on return. A web app can't promise this works on every phone; Apple's guidance is for native apps. Add "tap and hold a figure to peek" so one number can be shown without turning the blur off.
**Research.**
- [Apple QA1838: preventing sensitive information from appearing in the task switcher](https://developer.apple.com/library/ios/qa/qa1838/_index.html): Apple's own guidance, because the switcher snapshot is a known leak.
- [bunq: How can I hide my balance?](https://help.bunq.com/articles/how-can-i-hide-my-balance): a Dutch bank the household already uses (bunq CSVs are supported) does this with one gesture.
- [N26: discreet mode](https://n26.com/en-de/blog/discreet-mode): hide figures by turning the phone face down. Privacy as a gesture, not a setting.
- [Revolut: Why is my balance blurry?](https://help.revolut.com/en-NZ/help/profile-and-plan/security-and-personal-data/why-is-my-balance-blurry/): blurred by default, tap to reveal.

### 8. Start from your bank, not from a sample (bold)
**Problem.** On day one, the person is given a fictional budget to delete or a blank one to build from memory. They already have the real answer in their banking app: what they actually spend.
**Where.** `UnlockPage.tsx:44-47` (Create: sample or blank), `seed.ts`, `bankParse.ts` + `bankMatch.ts` (suggestions), `insights.ts`.
**Idea.** A third start option: "Build it from my bank exports". Drop in two or three months of CSVs. The app files rows with its existing suggestions, then proposes groups and lines with the average as the plan ("Food €412 a month, from 3 months"). The person adjusts the plan, and bank rows arrive already reviewed.
**Research.**
- [Monarch: Creating your budget](https://help.monarch.com/hc/en-us/articles/360048883631-Creating-Your-Budget-in-Monarch): suggests budget amounts from past spending so the first plan isn't a guess.
- [Copilot Money: Quick start guide](https://help.copilot.money/en/articles/11157550-quick-start-guide): onboarding starts with history and categories, then builds the budget from them.
- [YNAB: File-based import](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo.md): CSV-first setup for people without bank connections.

### 9. "This month is accounted for": a closing check in Review (safe)
**Problem.** After importing and confirming rows, the question that's left is "did we catch everything?" Quick adds that never matched a bank row could be cash, or a duplicate filed under the wrong line, and nothing points them out.
**Where.** `ReviewPage.tsx` (tabs New / Matched / Other); `Txn.bankId` (`types.ts:49`); the Revolut parser already reads a `Balance` column that it then drops (`bankParse.ts:9`).
**Idea.** A per-month footer in Review: "October: 142 bank rows handled · 3 quick adds with no bank row (2 look like duplicates) · cash €40". Each count is tappable. When the export has a balance, add "bank balance moved −€1.180, budget explains −€1.140".
**Research.**
- [YNAB: Reconciling accounts](https://support.ynab.com/en_us/reconciling-accounts-a-guide-BJFE3fHys.md): a short ritual that ends with "your budget matches your bank".
- [YNAB: 8 myths about reconciliation](https://www.ynab.com/blog/8-myths-about-reconciliation-in-ynab): explains why the check feels reassuring, not like a chore.
- [YNAB: Mobile reconciliation on iOS](https://www.ynab.com/blog/mobile-reconciliation-now-on-ios): the same check made to fit a phone.

### 10. Help choosing the passphrase (safe)
**Problem.** The passphrase is the only key to the budget (`crypto.ts`), and the person is asked to invent it on the spot. Tired people pick short ones, or ones they forget.
**Where.** `UnlockPage.tsx:135-190` (Create: two password fields, `MIN` length, a hint).
**Idea.** A "Suggest one" button that fills four random words (for example from a Dutch or English diceware list, chosen with `crypto.getRandomValues`), a plain strength line ("about as hard to guess as …"), and a reminder to save it in the phone's password manager (`autoComplete="new-password"` is already set). This happens at creation; 11-27's recovery kit covers what to do after.
**Research.**
- [EFF: dice-generated passphrases](https://eff.org/dice): random words, explained for non-experts.
- [EFF: new wordlists for random passphrases](https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases): word lists made to be easy to type and remember.
- [Privacy Guides: passwords overview](https://www.privacyguides.org/en/basics/passwords-overview/): why diceware plus a password manager is the recommended default.

### 11. Paste any grocery list (bold variant: what it costs at Aldi vs AH)
**Problem.** The paste box wants `name; qty; price; per week`. A list copied from Notes ("2x melk", "bananen 2,29") or the AH app is mostly skipped, so people type prices in one by one.
**Where.** `parseGroceryList` in `GroceriesPage.tsx:16-45`; the Paste a list block at `:236-249`.
**Idea.** Safe: also accept loose lines, such as "2x Melk 1,29", "Melk 1,29", or a name only. Read a leading "2x" as quantity and the last number as price. Items without a price get added with an amber "price?" chip instead of being skipped. Bold: look up a typical price per item from the open Checkjebon supermarket data, and show "this week's list: €96 at AH, €81 at Aldi".
**Research.**
- [Checkjebon wiki (GitHub)](https://github.com/supermarkt/checkjebon/wiki): open, community-maintained Dutch supermarket prices behind a free comparison site.
- [Consumentenbond: grocery price comparison](https://www.consumentenbond.nl/geldgids/geldgids-uitgelicht/prijsvergelijker-boodschappen): people in the Netherlands already compare baskets across chains.
- [Kassa: 2025 grocery basket, Aldi cheapest, AH most expensive](https://www.bnnvara.nl/kassa/artikelen/kassas-boodschappenmandje-2025-aldi-voordeligste-ah-duurste-supermarkt): shows how big the gap between chains is.

### 12. In het Nederlands (bold, larger effort)
**Problem.** One partner may simply be more at home in Dutch. Payee names, bank text and Nibud notes are already Dutch, so English labels next to them read as a mix.
**Where.** `index.html` (`lang="en"`), month and day names hard-coded in `cycle.ts:3-5`, labels in every page. `format.ts` already uses `nl-NL` for amounts.
**Idea.** A language switch in Settings, saved per device (not in the shared budget), so each partner picks their own. Start with dates and month names through `Intl.DateTimeFormat('nl-NL')`, then the copy. A cheap first step is moving the strings into one file.
**Research.**
- [Splitwise on the Dutch App Store](https://apps.apple.com/be/app/splitwise/id458023433?l=nl): the shared-costs app couples already use ships fully in Dutch.
- [MDN: Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat) (known): Dutch month and day names come built in, with no translation files.

## Small things noticed (not ideas)
- The bank error copy (`bankParse.ts:97`) names only bunq and Revolut. It should say what it did find in the header.
- `insights.ts:63` and `:78` special-case the line id `eatingout`. Renamed or custom lines won't get the eating-out insight. That's fine for the seed, and worth a mention if onboarding (idea 8) creates new line ids.

## Notes for pass 2
- Checks that would sharpen or kill ideas: an ING CSV sample through `parseBankCsv` (idea 1); a payday-25 month where the 25th is a weekend, through `monthKeyForDate` (idea 2); whether `copyMonth` also copies `fromSavings` and how a future month picks up edits (ideas 3 and 4); whether `visibilitychange` fires before the iOS snapshot in a home-screen web app (idea 7).
- Strongest on user impact against effort: 1 (ING, silent wrong data), 3 (edit forward), 2 (weekend payday). Strongest bold ones: 8 (start from your bank) and 4 (money calendar).
