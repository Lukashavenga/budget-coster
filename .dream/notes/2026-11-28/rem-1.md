# REM 2026-11-28, pass 1 (wander)

Lens: two people running one household budget, mostly on phones, replacing a yearly spreadsheet (`.dream/config.md`). Tonight's only code change is the backup-due reminder (`abb471e`, PR #15), so this pass starts there and then looks at the product as a whole.

What I read: `decisions.md`, `deep-sleep-1.md`, last night's `rem-1/2/3.md` and `waking-up.md`, the Dream Journal `nights` for coster-budget (2026-11-26, 2026-11-27) and `decisions` (empty: nothing dropped, nothing "later"). `CLAUDE.md` is the Project Board section only; `.agent/` doesn't exist.

Not repeated from earlier nights: partner logins, settle-up, install as an app, share target, bank connection, year view, yearly bills, rollover, upcoming bills, web push, the phone tab bar (standing "idea" item), recovery key, Year in Coster, split a receipt across lines, Cloudflare Access, legacy purge, CLAUDE.md index. Where an idea below leans on one of them, it says so.

## What I saw from the user's side
- **The backup now has a reminder, but the file still lands in Downloads, unencrypted.** `exportBackup()` calls `downloadJSON` (`src/lib/backup.ts:35-38`). On an iPhone that's a file in Safari's Downloads that nobody will find again, and Settings now says plainly that it isn't encrypted. The reminder protects against forgetting; it doesn't yet make the backup useful or safe.
- **Two phones on one login can silently drop a spend.** On a sync conflict the newer server copy wins and the local edit is thrown away: "Newer changes from another device were loaded; your last edit here was not saved." (`src/lib/store.tsx:404-406`). The household shares a login today (last night's "you" item), so the partner logging a coffee while the owner logs groceries is exactly this case.
- **Unlocking on a new phone means typing a long passphrase.** The derived key is remembered in IndexedDB once unlocked (`src/lib/crypto.ts:111-113`), but a new device, a cleared browser or signing out means typing it again.
- **The month starts on payday, but nothing marks the moment.** "Copy to next month" exists; there's no guided "how did we do, what's the plan" ritual for two people.
- **Review on a phone is a list.** Learned payees already exist (`ReviewPage.tsx:283-286`, `bankMatch.ts:135`), so most rows are one tap. The remaining ones are triage, which phones do best one card at a time.
- **Groceries is a planning sandbox** (`types.ts:110-112`). It never comes with you into the shop.
- **Fixed costs creep.** Bank rows carry payee and amount, and learned payees map them to lines, but nothing notices when Ziggo or the insurer quietly goes up.

## Ideas

### 1. Never lose a spend when two phones save at once
**Problem.** A conflict throws away the local edit (`store.tsx:404-406`). The notice is honest but the spend is gone, and the person has to remember what they typed.
**Idea.** On a 409, merge instead of replace: transactions are keyed by `id` and mostly appended, so take the union of both sides' `txns` (and bank rows by `id`), keep the server's plan, and push again. Only real clashes (both sides edited the same line's plan) get a small "Kept the other phone's plan for Groceries" note. All client-side, inside the decrypted data, so the server still sees only ciphertext.
- [James Long, "Actual: Using CRDTs in the Wild"](https://jlongster.com/using-crdts-in-the-wild): how Actual Budget, an encrypted local-first budget app, merges edits from several offline devices without losing any.
- [Linear: offline mode](https://linear.app/docs/offline-mode): changes made offline are queued and merged on reconnect, so people never see "your edit was not saved".
- [Evil Martians: local-first storage, sync and conflicts](https://evilmartians.com/chronicles/cool-front-end-arts-of-local-first-storage-sync-and-conflicts): a practical guide to per-record merge rules, the lighter alternative to a full CRDT that fits a JSON blob like this one.

### 2. Back up to iCloud Drive or Google Drive in one tap
**Problem.** Builds on PR #15. The nudge works, but on a phone "Export JSON" drops a file in Downloads, where it's easy to lose and gets wiped with the browser.
**Idea.** On phones, "Export" opens the system share sheet with the file (`navigator.share({ files })`), so it can go straight to Files › iCloud Drive, Google Drive, or a message to the partner. Desktop keeps the download. The nudge copy becomes "Save a copy to iCloud Drive".
- [web.dev: how to share files](https://web.dev/patterns/files/share-files): the Web Share API pattern for sharing a generated file, with `canShare` to fall back to download.
- [MDN: Navigator.share()](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share): supported in Safari on iOS and Chrome on Android, which covers both phones.

### 3. A backup file that's locked like the budget
**Problem.** The export is plaintext; once it sits in iCloud or a chat, the household's whole financial year is readable by anyone with the file.
**Idea.** Export offers "Protect with a password" (on by default in cloud mode): the same envelope format the vault uses, with its own password. Import asks for it. A plain JSON stays available behind "Advanced" for spreadsheets.
- [Bitwarden: encrypted exports](https://bitwarden.com/help/encrypted-export/): offers an account-restricted or password-protected export, so a backup can live anywhere without exposing the vault.
- [Bitwarden blog: flexible encrypted vault exports](https://bitwarden.com/blog/flexible-encrypted-vault-exports/): why they added a password option that can be decrypted without the original account, which matters if the account is the thing you lost.

### 4. Unlock with Face ID (bold, owner's call)
**Problem.** A new phone or a cleared browser means typing the long passphrase on a phone keyboard. People pick shorter passphrases because of this.
**Idea.** After unlocking, offer "Use Face ID next time": a passkey with the WebAuthn PRF extension wraps the vault key, so Face ID or the fingerprint sensor unlocks without the server ever seeing the key. It also becomes a second way in if the passphrase is forgotten. Touches the crypto envelope, so it's a "you" call (same family as last night's recovery key).
- [Bitwarden: PRF, WebAuthn and its role in passkeys](https://bitwarden.com/blog/prf-webauthn-and-its-role-in-passkeys/): explains how PRF lets a passkey produce a key that decrypts the vault, end-to-end encrypted.
- [Bitwarden: log in and unlock with passkeys](https://bitwarden.com/help/login-with-passkeys/): the shipped user flow, including which browsers and platforms support it.

### 5. The payday check-in, for two
**Problem.** Each cycle starts on payday, but the app treats it like any other day. The couple's "money talk" happens elsewhere, or not at all.
**Idea.** On the first open after payday, a 3-step card: (1) last month in three numbers (saved, over-plan lines, biggest surprise, from `spendingInsights`); (2) "Start December": copy the plan, with the over-plan lines highlighted to adjust; (3) "Done for this month" with a small celebration. Takes two minutes on one phone, side by side on the sofa.
- [YNAB: financial intimacy and the budget meeting](https://www.ynab.com/financial-intimacy-the-budget-meeting/): YNAB's case for a short regular budget meeting as a couple, with a simple agenda.
- [Monarch: Monthly Progress Report](https://help.monarch.com/hc/en-us/articles/4402543752468-Monthly-Progress-Report): one screen that recaps the month's income, spending and savings, built for exactly this look-back.
- [Apartment Therapy: our monthly financial review date](https://www.apartmenttherapy.com/financial-review-date-37231534): a couple's ritual written up, showing that the habit sticks when it's short and the same every month.

### 6. Review bank rows one card at a time
**Problem.** On a phone, a list of 30 rows with dropdowns is fiddly. Learned payees handle the easy ones; the rest need a decision each.
**Idea.** "Review on phone" mode: one row per card (payee, amount, date, suggested line as a big button), swipe right to accept the suggestion, left to ignore, tap to pick another line. The existing Undo (`ReviewPage.tsx:238`) becomes a shake or an "Undo" toast. Counter: "7 left".
- [Monarch: review on the go and smart split](https://www.monarch.com/review-on-the-go-and-smart-split): mobile transaction review built for quick one-by-one decisions.
- [Copilot Money: "To review" card](https://www.copilot.money/dispatch/to-review-card-for-mac): new transactions wait in a To review queue you clear in seconds; the app's best-loved habit loop.
- [Rocket Money: transaction category review](https://help.rocketmoney.com/en/articles/13778317-transaction-category-review): confirm or change the suggested category per transaction, teaching it as you go.

### 7. Take the grocery list into the shop
**Problem.** Groceries is a planner (`GroceriesPage.tsx`, sandbox in `types.ts:110-112`), but the actual moment is in the aisle, phone in one hand.
**Idea.** "Shopping mode": the planned items as a big tick list, a running total against this week's grocery plan, and at checkout one tap: "Log €63,40 on Groceries". Bold extension: the partner sees ticks live once there are two logins.
- [Apple: grocery lists in Reminders](https://support.apple.com/105086): iOS sorts items into sections automatically and ticks feel instant; the bar people already know.
- [Bring!: collaborative shopping lists](https://getbring.com/en/features/collaborative): a shared list where both partners see what's been bought, popular with households in NL and DACH.

### 8. A badge on the app icon for what's waiting
**Problem.** Rows to review and a due backup only show once the app is open.
**Idea.** Once installed (last night's "install as an app"), set the home-screen icon badge to the number of bank rows waiting (plus 1 when a backup is due). No push server needed: it updates whenever the app runs.
- [WebKit: badging for home screen web apps](https://webkit.org/blog/14112/badging-for-home-screen-web-apps/): `navigator.setAppBadge()` works for home-screen web apps on iOS 16.4+.
- [MDN: display a badge on the app icon](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Display_badge_on_app_icon): the pattern and fallbacks, also supported on Android and desktop Chrome.

### 9. "Hey Siri, log four euros coffee"
**Problem.** Quick add is fast, but it still needs the app open and two taps.
**Idea.** Quick add accepts a deep link with the amount and line prefilled (for example `#/add?amount=4&line=coffee`), and Settings offers a ready-made Apple Shortcut: Siri asks "How much?", then opens the link, and you tap Save. On Android, the same link works from a home-screen shortcut.
- [Apple Shortcuts User Guide](https://support.apple.com/guide/shortcuts/apd621a1ad7a/ios): Shortcuts can ask for input and open a URL, which is enough to drive a web app by voice or from the Action button.
- [Copilot Money: interactive widgets for iOS 17](https://www.copilot.money/dispatch/interactive-widgets-for-ios-17): a budgeting app that moved its key action out of the app and onto the home screen, the native version of the same idea.

### 10. Savings goals with a face (bold)
**Problem.** Savings is a line with a plan amount. "Holiday to Italy" and "new sofa" look the same as "buffer", and nothing shows progress.
**Idea.** Mark a savings line as a goal: name, target, date, and an emoji or photo. The line shows "€640 of €1.800 · on track for June", and Budget gets a small strip of goal cards. Different from last night's yearly bills (money that will leave) because this is money the couple is choosing to keep.
- [Monzo: Pots](https://monzo.com/features/pots): named pots with pictures and goals make saving feel like a real thing you're building towards.
- [Monzo blog: set savings goals](https://monzo.com/blog/2018/07/19/set-savings-goals): why a target on a pot (with a progress ring) gets people to save more.

### 11. "Ziggo went up by €4"
**Problem.** Fixed costs creep up one price rise at a time, and a plan copied month to month hides it.
**Idea.** A new insight in `insights.ts`: when a learned payee's monthly amount rises by more than 5% against its last three months, say so ("Ziggo €59,50 a month, up from €55,50 since October") with an "Update plan" action. Builds on the bank rows the app already has, no new data.
- [Rocket Money: spot subscription price increases](https://www.rocketmoney.com/learn/personal-finance/is-there-an-app-that-can-tell-me-when-my-subscription-price-increased): price-increase alerts are one of the features people cite for keeping the app.
- [Origin: subscription price increase tracking](https://useorigin.com/resources/blog/is-there-an-app-that-can-tell-me-when-my-subscription-price-increased): the same feature in a newer app, which shows it's now an expected part of money apps.

### 12. Snap a receipt, read on the phone (bold)
**Problem.** After a big shop, typing the total is fine; remembering which part was household or a gift isn't.
**Idea.** On Quick add, a camera button: take a photo of the receipt, read the total (and optionally lines) on the device with WebAssembly OCR, prefill the amount. The photo never leaves the phone. Pairs with last night's "split a receipt" later.
- [Tesseract.js](https://github.com/naptha/tesseract.js): OCR that runs entirely in the browser, so a privacy-first app can read a receipt without uploading it.
- [Splitwise on the App Store](https://apps.apple.com/us/app/splitwise/id458023433): receipt scanning is one of Splitwise Pro's headline features, showing people will use a camera to enter expenses.

### 13. Ask your budget a question, privately (bold, owner's call)
**Problem.** "Can we afford a €400 weekend in February?" needs mental maths across lines and months.
**Idea.** A question box on Budget that answers from the decrypted data in the browser: "You have €212 left on Eating out and €1.140 unplanned in February; it fits if you move €190 from Clothes." Starting point is a rules-based "what if" calculator; a language model would have to see decrypted figures, so that version is the owner's call on privacy.
- [Monarch: AI features](https://help.monarch.com/hc/en-us/articles/16116906962452-About-Monarch-s-AI-Features): an assistant that answers questions about your own spending and budget in plain language.
- [Copilot Intelligence](https://copilot.money/intelligence): Copilot's on-app intelligence for spending explanations, a second take on "explain my money to me".

## Small things noticed (not ideas)
- The legacy-plaintext download on Unlock (`UnlockPage.tsx:174`) calls `downloadJSON` directly, so it doesn't reset the backup clock (already in `deep-sleep-1.md`). From the user's side it means one extra nudge at most.

## Notes for pass 2
- Strongest on user value against fit: **1** (silent data loss, client-only, touches `store.tsx`/`sync.ts`), **2** (small, builds straight on PR #15), **3** (makes 2 safe; reuses `crypto.ts`), **5** (the spreadsheet's "how did we do" moment, mostly existing pieces), **6** (phone-first Review).
- 4 and 13 touch crypto or privacy and are "you" calls. 8 needs the manifest (last night's install item). 7's live ticks need partner logins.
- Deep sleep 2 should check:
  - how often a conflict actually drops a txn: does the 409 path keep any local txns (`store.tsx:404-406`, `applyServer`)?
  - whether `navigator.share` with a JSON file works in iOS Safari (MIME `application/json` may need to be `text/plain`);
  - whether the router accepts query parameters on `#/add` (`src/lib/router.ts`, 22 lines);
  - which Review rows still need a manual pick in the sample data (how many cards idea 6 would show).
