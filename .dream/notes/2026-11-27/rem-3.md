# REM 2026-11-27, pass 3 (storyboard)

Inputs: `deep-sleep-3.md` (built A as `7616c88` on `dream/2026-11-27-proposals`, dropped B for size), `rem-2.md` (A-D, runner-up settle-up, "you" pool 1/5/11/13a), `rem-1.md` (research links), `deep-sleep-2.md` (verdicts, file:line), `decisions.md` (no journal decisions, nothing dropped or "later"). No code, memory or git changed in this pass.

Last night's journal items (Cloudflare Access on previews, legacy plaintext purge, CLAUDE.md index) are unchanged and nothing tonight makes them more valuable than the picks below, so they are not re-raised.

## How I ranked
User impact against effort, for two people on phones:

| Item | Kind | Impact | Effort | Why this rank |
| --- | --- | --- | --- | --- |
| Backup-due reminder | pr | 4 | 1 | Protects the one thing that can't be recovered; already built and checked |
| Phone tab bar | idea | 4 | 2 | Measured bug at 390px; every phone page benefits |
| Let your partner log spends too | you | 5 | 5 | The biggest gap for a two-person household, gated on `migrations/` and crypto, so only the owner can start it |

Not picked (kept for later nights): Install as an app (3/2, should ship with or after the tab bar, `rem-2.md` C), Yearly bills set aside (4/3, `rem-2.md` D), Settle-up on actuals (runner-up, needs the owner to confirm they use `split`). Bank connection and web push stay in the pool: both are owner calls with heavier never-touch changes (`wrangler.toml`, `migrations/`) and less certain value.

## Storyboard

### 1. A reminder to back up before it's too late (pr)
- **Why it matters:** if the browser's data is cleared or the passphrase is forgotten, a recent export is the only way back, and right now nothing tells you when you last made one.
- **Impact:** 4 · **Effort:** 1
- **Research**
  - [1Password Emergency Kit](https://support.1password.com/emergency-kit/): makes the safety net part of the normal flow and names the consequence plainly.
  - [1Password recovery codes](https://support.1password.com/recovery-codes/): recovery that works without the company being able to read your data, the model for the later recovery-key step.
- **Diagram**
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
  A -- no --> T{Days since last export or clockStart >= 30?}
  T -- no --> N
  T -- yes --> B[Show Backup due card]
  B -->|Export JSON| E[Download JSON + markExported] --> N
  B -->|Remind me next week| Z[snoozeUntil = now + 7 days] --> N
  SET[Settings > Export JSON] --> E
```
- **Screenshots**
  - `shots/before-settings-backup.jpg`: before. Settings › Your data has Export and Import, with no sign of when you last backed up.
  - `shots/after-backup-nudge.jpg`: after. The calm green "Backup due" card at the top of Budget, 37 days after the last export, with [Export JSON] and "Remind me next week".
  - `shots/after-backup-settings.jpg`: after. "Last backup on this device: 21 Oct · 37 days ago · the file isn't encrypted", amber dot while due.
- **Proposal:** merge the proposals PR's backup commit. After 30 days without an export (with 30 days' grace for existing users), a quiet card offers a one-tap export or a week's snooze; Settings always shows the last backup date. It is client-only, one localStorage key, and never shown on Quick add.
- **Evidence:** commit `7616c88` "Add a backup-due reminder after 30 days without an export" (`src/lib/backup.ts` new, `src/components/Shell.tsx`, `src/pages/SettingsPage.tsx`, `src/styles.css`; +108/-3), check command passed (`deep-sleep-3.md`). Problem: a forgotten passphrase loses the vault (`src/lib/crypto.ts:4-10`, README "Encryption"); export was the only backup path (`SettingsPage.tsx:127` before the change, `deep-sleep-2.md` idea 13).

### 2. Put Review and Settings back within reach on phones (idea)
- **Why it matters:** on a phone the top nav cuts off at "Revi", Groceries and Settings are off-screen, and the Review badge saying bank rows are waiting is hidden.
- **Impact:** 4 · **Effort:** 2
- **Research**
  - [Apple HIG: tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md): a bottom tab bar for top-level navigation, about five items, with badges for new content.
  - [MacStories: iPhone tab bar lessons](https://www.macstories.net/links/iphone-tab-bar-lessons/): bottom tabs beat hidden or top navigation for one-handed use.
- **Diagram**
```mermaid
flowchart LR
  P{Viewport <= 760px?} -- no --> SB[Desktop sidebar, unchanged]
  P -- yes --> R{Route}
  R -- add --> Q[Quick add full-screen, no tab bar]
  Q -->|Save / Full budget| BU
  R -- budget/review/groceries/settings --> T[Slim top bar: brand + In/Out toggles]
  T --> BAR[Bottom tab bar: Budget · Review 4 · + · Groceries · Settings]
  BAR -->|+| Q
  BAR -->|Review| RV[Review, badge visible]
  BAR -->|Budget| BU[Budget]
```
- **Screenshots**
  - `shots/before-budget-top.jpg`: before. The phone nav strip ends at "Revi"; Groceries, Settings and the badge are off-screen.
  - `shots/concept-tab-bar.jpg`: concept. A bottom bar with Budget, Review (badge 4), a raised +, Groceries and Settings, above the home indicator.
- **Proposal:** on phones only, render the nav a second time as a bottom tab bar outside `.sidebar` in `Shell`, hide the top strip, and pad `.main` and the bar with `env(safe-area-inset-bottom)`. Quick add stays full-screen without the bar, so its keypad is never covered. Build it on its own next night, as one reviewable change.
- **Evidence:** `.nav { flex-direction: row; overflow-x: auto; }` at `src/styles.css:644`, measured 197px wide with 389px of content at 390px (`deep-sleep-2.md` idea 12). `backdrop-filter` on `.sidebar` (`src/styles.css:49`) is why the bar must live outside it (`deep-sleep-3.md` "Dropped B"). Quick add renders outside `Shell` (`src/App.tsx:19`).

### 3. Decide how your partner gets their own login (you)
- **Why it matters:** half the household can't log a coffee or a grocery run without the owner's email and passphrase, so receipts get relayed or the budget drifts.
- **Impact:** 5 · **Effort:** 5
- **Research**
  - [Monarch for Couples](https://help.monarch.com/hc/en-us/articles/20926382202004-Monarch-for-Couples): invite a partner with their own login; both see the same budget at no extra cost.
  - [YNAB Together](https://www.ynab.com/ynab-together): several people share one subscription and choose which budgets to share.
  - [Monzo joint accounts](https://monzo.com/features/joint-accounts): each partner has their own app view of one shared balance, notified when either spends.
- **Diagram**
```mermaid
flowchart TD
  Y{Owner: share one vault with a second member?} -- no --> K[Keep one login; partner stays a name + split]
  Y -- yes --> M[Owner approves a migrations change: vault membership + invites]
  M --> E[Envelope v2: random data key, wrapped once per member passphrase]
  E --> I[Owner sends invite link]
  I --> S[Partner signs in with own email, sets own passphrase]
  S --> W[Data key wrapped for partner; server still can't read the budget]
  W --> L[Both log spends; each Txn shows who added it]
  E -.same mechanism.-> RK[Later: recovery key as a second wrapped copy]
```
- **Screenshots**
  - `shots/before-settings.jpg`: before. Settings › Household holds the partner only as a name and a share; there is no way to invite them. No concept mockup was made, because the decision comes before the design.
- **Proposal:** the owner decides whether to move from one vault per user to a shared vault with per-member wrapped keys, and approves the `migrations/` change it needs. Once that's a yes, a later night can design the invite flow and envelope v2, which also unlocks a passphrase recovery key.
- **Evidence:** `vaults.user_id` is the primary key, one vault per user (`migrations/0002_auth_and_vaults.sql:22-27`); the key is derived straight from the passphrase with no per-member wrapping (`src/lib/crypto.ts:46-56`); `Txn` has no author (`src/lib/types.ts:42-56`); the partner exists only as a name and the `inc-partner` income source (`src/lib/store.tsx:240-261`). `migrations/` is never-touch (`.dream/config.md`). Verdict "confirmed, large, owner" in `deep-sleep-2.md` idea 1.
